const pool = require('../config/db');
const LetterModel = require('../models/letterModel');
const LetterDraftModel = require('../models/draftModel');
const { notify } = require('../bridge/push');
const { httpError } = require('../utils/http');

const isOwner = (letter, user) =>
  letter.is_student === (user.role === 'STUDENT') && letter.sender_id === user.id;

async function resolveRecipient(client, raw, user) {
  const id = Number(raw && raw.id);
  const isStudent = Boolean(raw && raw.isStudent);
  if (!Number.isInteger(id) || id <= 0) throw httpError(400, '받는 사람 정보가 올바르지 않습니다.');
  if (isStudent && user.role === 'STUDENT') throw httpError(403, '학생은 다른 학생에게 편지를 보낼 수 없습니다.');
  const { rows } = isStudent
    ? await client.query('SELECT id, name FROM students WHERE id = $1 AND school_id = $2', [id, user.schoolId])
    : await client.query(
        `SELECT t.id, t.name FROM teachers t
         JOIN teacher_schools ts ON ts.teacher_id = t.id
         WHERE t.id = $1 AND ts.school_id = $2`,
        [id, user.schoolId]
      );
  if (!rows[0]) throw httpError(400, '같은 학교의 받는 사람을 찾을 수 없습니다.');
  return { id: rows[0].id, isStudent, name: rows[0].name };
}

exports.listLetters = async (req, res) => {
  res.json(await LetterModel.list(req.user));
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

exports.getDraft = async (req, res) => {
  try {
    res.json({ draft: await LetterDraftModel.findByUser(req.user.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '초안 조회 실패' });
  }
};

exports.upsertDraft = async (req, res) => {
  const { title, contents, media, recipients, isSchoolLetter } = req.body || {};
  if (typeof contents !== 'string') {
    throw httpError(400, '편지 내용을 입력해 주세요.');
  }
  if (title !== undefined && title !== null && typeof title !== 'string') {
    throw httpError(400, '제목이 올바르지 않습니다.');
  }
  if (!Array.isArray(recipients)) {
    throw httpError(400, '받는 사람 정보가 올바르지 않습니다.');
  }
  if (recipients.length > 30) {
    throw httpError(400, '받는 사람은 최대 30명입니다.');
  }
  if (recipients.some((r) => !r || typeof r.isStudent !== 'boolean')) {
    throw httpError(400, '받는 사람 정보가 올바르지 않습니다.');
  }

  try {
    const draft = await LetterDraftModel.save(req.user, { title, contents, media, recipients, isSchoolLetter });
    res.json({ draft });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '초안 저장 실패' });
  }
};

exports.deleteDraft = async (req, res) => {
  try {
    await LetterDraftModel.remove(req.user.id);
    res.json({ status: 'SUCCESS' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '초안 삭제 실패' });
  }
};

exports.createLetter = async (req, res) => {
  const { recipients, title, contents, media, replyTo, isSchoolLetter } = req.body;
  if (typeof contents !== 'string' || !contents.trim()) throw httpError(400, '편지 내용을 입력해 주세요.');
  if (title !== undefined && title !== null && typeof title !== 'string') throw httpError(400, '제목이 올바르지 않습니다.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let finalRecipients = [];
    let replyToId = null;
    let schoolLetter = false;

    if (replyTo !== undefined && replyTo !== null && replyTo !== '') {
      const parentId = Number(replyTo);
      if (!Number.isInteger(parentId) || parentId <= 0) throw httpError(400, '답장할 편지가 올바르지 않습니다.');
      const parentRes = await client.query('SELECT * FROM letters WHERE id = $1 FOR UPDATE', [parentId]);
      const parent = parentRes.rows[0];
      if (!parent) throw httpError(404, '답장할 편지를 찾을 수 없습니다.');
      if (req.user.role !== 'TEACHER' || parent.sender_school_id !== req.user.schoolId || !parent.is_student) {
        throw httpError(403, '답장 권한이 없습니다.');
      }
      const allowed = await client.query(
        'SELECT 1 FROM letter_recipients WHERE letter_id = $1 AND is_student = false AND recipient_id = $2',
        [parentId, req.user.id]
      );
      if (!allowed.rowCount) throw httpError(403, '답장 권한이 없습니다.');
      finalRecipients = [await resolveRecipient(client, { id: parent.sender_id, isStudent: true }, req.user)];
      replyToId = parentId;
    } else if (Array.isArray(recipients) && recipients.length > 0) {
      if (req.user.role === 'TEACHER') throw httpError(403, '선생님은 답장만 보낼 수 있습니다.');
      if (recipients.length > 30) throw httpError(400, '받는 사람은 최대 30명입니다.');
      finalRecipients = [];
      for (const r of recipients) {
        finalRecipients.push(await resolveRecipient(client, r, req.user));
      }
    } else if (req.user.isAdmin && isSchoolLetter) {
      schoolLetter = true;
    } else {
      throw httpError(400, '받을 사람을 선택해 주세요.');
    }

    if (schoolLetter && !req.user.isAdmin) throw httpError(403, '학교 전체 편지는 관리자만 보낼 수 있습니다.');

    const { rows } = await client.query(
      `INSERT INTO letters
        (sender_id, sender_name, is_student, sender_school_id, sender_school_name,
         sender_graduation_year, title, contents, media, reply_to, is_school_letter)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        req.user.id, req.user.name, req.user.role === 'STUDENT', req.user.schoolId, req.user.schoolName,
        req.user.gradYear || null, title || null, contents,
        Array.isArray(media) ? media.filter((m) => typeof m === 'string' && /^[A-Za-z0-9_-]{1,128}\.(webp|png|jpg|jpeg|gif)$/i.test(m)).slice(0, 10) : [],
        replyToId, schoolLetter
      ]
    );
    const letter = rows[0];
    for (const r of finalRecipients) {
      await client.query(
        `INSERT INTO letter_recipients (letter_id, recipient_id, recipient_name, is_student)
         VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [letter.id, r.id, r.name, r.isStudent]
      );
    }
    await client.query('COMMIT');
    await LetterDraftModel.remove(req.user.id).catch((err) => console.error('초안 삭제 실패:', err.message));
    const result = LetterModel.formatLetter(letter, req.user);
    const targets = await LetterModel.getRecipients(letter.id);
    notify(targets, {
      title: letter.is_school_letter ? '학교 전체 편지' : '새 편지가 도착했습니다',
      body: title || contents.slice(0, 60),
      url: `/letters/${letter.id}`
    }).catch((err) => console.error('알림 실패:', err.message));
    return res.status(201).json(result);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.updateLetter = async (req, res) => {
  const { title, contents, media } = req.body;
  if (typeof contents !== 'string' || !contents.trim()) throw httpError(400, '편지 내용을 입력해 주세요.');
  const existing = await LetterModel.findByIdRaw(req.params.id);
  if (!existing) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
  if (!isOwner(existing, req.user)) return res.status(403).json({ error: '수정 권한이 없습니다.' });
  res.json(await LetterModel.update(req.params.id, req.user, { title, contents, media }));
};

async function canViewEdits(letter, user) {
  if (user.role === 'STUDENT') return Boolean(user.isAdmin && letter.sender_school_id === user.schoolId);
  if (user.role === 'TEACHER' && user.schoolId === letter.sender_school_id) {
    const { rowCount } = await pool.query(
      'SELECT 1 FROM letter_recipients WHERE letter_id = $1 AND is_student = false AND recipient_id = $2',
      [letter.id, user.id]
    );
    return rowCount > 0;
  }
  return false;
}

exports.getEdits = async (req, res) => {
  const letter = await LetterModel.findByIdRaw(req.params.id);
  if (!letter) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
  if (!(await canViewEdits(letter, req.user))) return res.status(403).json({ error: '수정 기록을 조회할 권한이 없습니다.' });
  if (letter.deleted_edit_history) return res.json([]);
  res.json(await LetterModel.getEdits(req.params.id));
};

exports.deleteEdits = async (req, res) => {
  const letter = await LetterModel.findByIdRaw(req.params.id);
  if (!letter) return res.status(404).json({ error: '편지를 찾을 수 없습니다.' });
  if (!isOwner(letter, req.user)) return res.status(403).json({ error: '삭제 권한이 없습니다.' });
  await LetterModel.deleteEdits(req.params.id);
  res.json({ status: 'SUCCESS' });
};

exports.uploadMedia = (req, res) => {
  res.status(501).json({ error: '편지 이미지 업로드는 준비 중입니다.' });
};

exports.getHome = async (req, res) => {
  res.json(await LetterModel.getHome(req.user));
};
