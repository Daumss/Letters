const pool = require('../config/db');
const UserModel = require('../models/userModel');
const { singleImage, toProfileWebp } = require('../bridge/upload');

exports.getMe = async (req, res) => {
  try {
    res.json(await UserModel.getMe(req.user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '내 정보 조회 실패' });
  }
};

exports.uploadPhoto = async (req, res) => {
  singleImage(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: '이미지를 선택해 주세요.' });
    try {
      const webp = await toProfileWebp(req.file.buffer);
      await UserModel.setPhoto(req.user.role, req.user.id, webp);
      res.json({ photo: webp.toString('base64') });
    } catch (convertErr) {
      console.error(convertErr);
      res.status(400).json({ error: '이미지 변환 실패' });
    }
  });
};

exports.getPhoto = async (req, res) => {
  const { role, id } = req.params;
  if (!['STUDENT', 'TEACHER'].includes(role)) return res.status(400).json({ error: '잘못된 역할입니다.' });
  const isOwner = req.user.role === role && req.user.id === Number(id);
  let allowed = isOwner;
  if (!allowed && req.user.role === 'TEACHER' && role === 'STUDENT') {
    const check = await pool.query(
      `SELECT 1 FROM students s
       JOIN teacher_schools ts ON ts.school_id = s.school_id
       WHERE s.id = $1 AND ts.teacher_id = $2`,
      [id, req.user.id]
    );
    allowed = check.rowCount > 0;
  }
  if (!allowed) return res.status(403).json({ error: '사진 조회 권한이 없습니다.' });

  try {
    const blob = await UserModel.getPhoto(role, id);
    if (!blob) return res.status(404).json({ error: '사진이 없습니다.' });
    res.type('webp').send(blob);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '사진 조회 실패' });
  }
};

exports.getSchoolIcon = async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT icon FROM schools WHERE id = $1', [req.params.id]);
    if (!rows[0] || !rows[0].icon) return res.status(404).json({ error: '학교 아이콘이 없습니다.' });
    res.type('webp').send(Buffer.from(rows[0].icon, 'base64'));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '학교 아이콘 조회 실패' });
  }
};

exports.uploadSchoolIcon = async (req, res) => {
  singleImage(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: '이미지를 선택해 주세요.' });
    try {
      const webp = await toProfileWebp(req.file.buffer);
      const icon = webp.toString('base64');
      await UserModel.setSchoolIcon(req.user.schoolId, icon);
      res.json({ icon });
    } catch (convertErr) {
      console.error(convertErr);
      res.status(400).json({ error: '이미지 변환 실패' });
    }
  });
};
