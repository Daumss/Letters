const LetterModel = require('../models/letterModel');
const { notify } = require('../bridge/push');

const isOwner = (letter, user) =>
  letter.is_student === (user.role === 'STUDENT') && letter.sender_id === user.id;

exports.listLetters = async (req, res) => {
  try {
    res.json(await LetterModel.list(req.user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '편지 목록 조회 실패' });
  }
};

exports.getLetter = async (req, res) => {
  try {
    const letter = await LetterModel.findById(req.params.id, req.user);
    if (!letter) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
    res.json(letter);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '편지 조회 실패' });
  }
};

exports.createLetter = async (req, res) => {
  const { recipients, title, contents, media, replyTo, isSchoolLetter } = req.body;
  if (typeof contents !== 'string' || !contents.trim()) {
    return res.status(400).json({ error: '편지 내용을 입력해 주세요.' });
  }
  if (replyTo) {
    const parent = await LetterModel.findByIdRaw(replyTo);
    if (!parent) return res.status(404).json({ error: '답장할 편지를 찾을 수 없습니다.' });
    if (req.user.role !== 'TEACHER' || parent.sender_school_id !== req.user.schoolId) {
      return res.status(403).json({ error: '답장 권한이 없습니다.' });
    }
    req.body.recipients = [{ id: parent.sender_id, isStudent: parent.is_student, name: parent.sender_name }];
  } else if (!Array.isArray(recipients) || recipients.length === 0) {
    if (!(req.user.isAdmin && isSchoolLetter)) {
      return res.status(400).json({ error: '받을 사람을 선택해 주세요.' });
    }
    req.body.recipients = [];
  }
  if (req.user.role === 'STUDENT' && req.body.recipients.some((r) => r.isStudent)) {
    return res.status(403).json({ error: '학생은 다른 학생에게 편지를 보낼 수 없습니다.' });
  }

  try {
    const letter = await LetterModel.create(req.user, req.body);
    const targets = await LetterModel.getRecipients(letter.id);
    notify(targets, {
      title: letter.is_school_letter ? '학교 전체 편지' : '새 편지가 도착했습니다',
      body: title || contents.slice(0, 60),
      url: `/letters/${letter.id}`
    }).catch((err) => console.error('알림 실패:', err.message));
    res.status(201).json(letter);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '편지 저장 실패' });
  }
};

exports.updateLetter = async (req, res) => {
  const { title, contents, media } = req.body;
  if (typeof contents !== 'string' || !contents.trim()) {
    return res.status(400).json({ error: '편지 내용을 입력해 주세요.' });
  }
  try {
    const existing = await LetterModel.findByIdRaw(req.params.id);
    if (!existing) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
    if (!isOwner(existing, req.user)) return res.status(403).json({ error: '수정 권한이 없습니다.' });
    res.json(await LetterModel.update(req.params.id, req.user, { title, contents, media }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '편지 수정 실패' });
  }
};

exports.getEdits = async (req, res) => {
  try {
    const letter = await LetterModel.findByIdRaw(req.params.id);
    if (!letter) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
    if (req.user.role !== 'TEACHER') return res.status(403).json({ error: '선생님만 조회할 수 있습니다.' });
    if (letter.deleted_edit_history) return res.json([]);
    res.json(await LetterModel.getEdits(req.params.id));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '수정 기록 조회 실패' });
  }
};

exports.deleteEdits = async (req, res) => {
  try {
    const letter = await LetterModel.findByIdRaw(req.params.id);
    if (!letter) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
    if (!isOwner(letter, req.user)) return res.status(403).json({ error: '삭제 권한이 없습니다.' });
    await LetterModel.deleteEdits(req.params.id);
    res.json({ status: 'SUCCESS' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '수정 기록 삭제 실패' });
  }
};

exports.uploadMedia = (req, res) => {
  res.status(501).json({ error: '편지 이미지 업로드는 준비 중입니다.' });
};

exports.getHome = async (req, res) => {
  try {
    res.json(await LetterModel.getHome(req.user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '메인 정보 조회 실패' });
  }
};
