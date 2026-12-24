const pool = require('../config/db');
const AdminModel = require('../models/adminModel');
const { notify } = require('../bridge/push');

exports.getHeatmap = async (req, res) => {
  try {
    res.json(await AdminModel.getHeatmap(req.user.schoolId));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '히트맵 조회 실패' });
  }
};

exports.setAdmin = async (req, res) => {
  const { studentId, isAdmin } = req.body;
  if (!Number.isInteger(Number(studentId))) {
    return res.status(400).json({ error: '학생 id가 필요합니다.' });
  }
  try {
    const updated = await AdminModel.setAdmin(req.user.schoolId, Number(studentId), Boolean(isAdmin));
    if (!updated) return res.status(404).json({ error: '학생을 찾을 수 없습니다.' });
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '관리자 지정 실패' });
  }
};

exports.preAdd = async (req, res) => {
  const { role, name, gradYear, subject } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: '이름을 입력해 주세요.' });
  try {
    if (role === 'STUDENT') {
      if (!Number.isInteger(Number(gradYear))) return res.status(400).json({ error: '졸업년도를 입력해 주세요.' });
      res.status(201).json(await AdminModel.preAddStudent(req.user.schoolId, name.trim(), Number(gradYear)));
    } else if (role === 'TEACHER') {
      res.status(201).json(await AdminModel.preAddTeacher(req.user.schoolId, name.trim(), subject || null));
    } else {
      res.status(400).json({ error: '역할이 올바르지 않습니다.' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '미리 추가 실패' });
  }
};

exports.getPersonLetters = async (req, res) => {
  const { role, id } = req.params;
  if (!['STUDENT', 'TEACHER'].includes(role)) return res.status(400).json({ error: '잘못된 역할입니다.' });
  try {
    res.json(await AdminModel.getPersonLetters(req.user.schoolId, role, Number(id)));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '편지 목록 조회 실패' });
  }
};

exports.notifyStudents = async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
  if (!title && !body) return res.status(400).json({ error: '알림 제목 또는 내용을 입력해 주세요.' });
  try {
    const { rows } = await pool.query('SELECT id FROM students WHERE school_id = $1', [req.user.schoolId]);
    const sent = await notify(
      rows.map((r) => ({ isStudent: true, id: r.id })),
      { title: title || '학교 알림', body, url: '/home' }
    );
    res.json({ status: 'SUCCESS', studentCount: rows.length, sent });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '알림 전송 실패' });
  }
};
