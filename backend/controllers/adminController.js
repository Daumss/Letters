const pool = require('../config/db');
const AdminModel = require('../models/adminModel');
const InvitationModel = require('../models/invitationModel');
const SchoolModel = require('../models/schoolModel');
const { notify } = require('../bridge/push');
const { randomToken, hashToken } = require('../utils/tokens');
const { getPublicOrigin } = require('../bridge/security');
const { httpError } = require('../utils/http');

async function resolveSchoolId(req, raw) {
  const fallback = req.user.schoolId;
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (!req.user.isGlobalAdmin) return fallback;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw httpError(400, '학교 id가 올바르지 않습니다.');
  const school = await SchoolModel.findById(id);
  if (!school) throw httpError(404, '학교를 찾을 수 없습니다.');
  return id;
}

exports.listSchools = async (req, res) => {
  if (!req.user.isGlobalAdmin) {
    return res.json([{ id: req.user.schoolId, name: req.user.schoolName }]);
  }
  res.json(await SchoolModel.listAll());
};

exports.getHeatmap = async (req, res) => {
  const schoolId = await resolveSchoolId(req, req.query.schoolId);
  res.json(await AdminModel.getHeatmap(schoolId));
};

exports.setAdmin = async (req, res) => {
  const { studentId, isAdmin } = req.body;
  const schoolId = await resolveSchoolId(req, req.body.schoolId);
  const id = Number(studentId);
  if (!Number.isInteger(id) || id <= 0) throw httpError(400, '학생 id가 필요합니다.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const school = await client.query('SELECT id FROM schools WHERE id = $1 FOR UPDATE', [schoolId]);
    if (!school.rows[0]) throw httpError(404, '학교를 찾을 수 없습니다.');
    const student = await client.query(
      'SELECT id, is_admin FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE',
      [id, schoolId]
    );
    if (!student.rows[0]) throw httpError(404, '학생을 찾을 수 없습니다.');
    if (student.rows[0].is_admin && !isAdmin) {
      const count = await client.query(
        'SELECT COUNT(*)::int AS count FROM students WHERE school_id = $1 AND is_admin = true',
        [schoolId]
      );
      if (count.rows[0].count <= 1) {
        throw httpError(409, '다른 관리자를 지정한 뒤 해제하세요.');
      }
    }
    const updated = await AdminModel.setAdmin(schoolId, id, Boolean(isAdmin), client);
    await client.query('COMMIT');
    return res.json(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.createOnboardLink = async (req, res) => {
  const role = req.body.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const targetId = Number(req.body.targetId);
  if (!Number.isInteger(targetId) || targetId <= 0) throw httpError(400, '대상 id가 필요합니다.');
  const schoolId = await resolveSchoolId(req, req.body.schoolId);
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (role === 'STUDENT') {
      const st = await client.query('SELECT id, terms, password_hash FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE', [targetId, schoolId]);
      if (!st.rows[0]) throw httpError(404, '해당 학교의 학생을 찾을 수 없습니다.');
      if (st.rows[0].terms && st.rows[0].password_hash) throw httpError(409, '이미 가입 완료된 학생입니다.');
    } else {
      const t = await client.query(`SELECT t.id, t.terms FROM teachers t JOIN teacher_schools ts ON ts.teacher_id=t.id WHERE t.id=$1 AND ts.school_id=$2 FOR UPDATE`, [targetId, schoolId]);
      if (!t.rows[0]) throw httpError(404, '해당 학교의 선생님을 찾을 수 없습니다.');
      if (t.rows[0].terms) throw httpError(409, '이미 가입 완료된 선생님입니다.');
    }
    const row = await InvitationModel.createInvite(client, {
      schoolId,
      invitedFrom: req.user.id,
      targetStudentId: role === 'STUDENT' ? targetId : null,
      targetTeacherId: role === 'TEACHER' ? targetId : null,
      tokenHash: hashToken(token),
      expiresAt,
      purpose: 'onboard',
    });
    await client.query('COMMIT');
    const origin = getPublicOrigin();
    const path = `/invitation#token=${encodeURIComponent(token)}`;
    return res.status(201).json({ id: row.id, token, path, url: origin ? `${origin}${path}` : path, expiresAt, role, targetId });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.createPasswordResetLink = async (req, res) => {
  const studentId = Number(req.body.studentId);
  if (!Number.isInteger(studentId) || studentId <= 0) throw httpError(400, '학생 id가 필요합니다.');
  const schoolId = await resolveSchoolId(req, req.body.schoolId);
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const student = await client.query(
      'SELECT id FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE',
      [studentId, schoolId]
    );
    if (!student.rows[0]) throw httpError(404, '해당 학교의 학생을 찾을 수 없습니다.');
    const row = await InvitationModel.createPasswordReset(client, {
      schoolId,
      createdBy: req.user.id,
      targetStudentId: studentId,
      tokenHash: hashToken(token),
      expiresAt,
    });
    await client.query('COMMIT');
    const origin = getPublicOrigin();
    const path = `/invitation#token=${encodeURIComponent(token)}`;
    return res.status(201).json({
      id: row.id,
      token,
      path,
      url: origin ? `${origin}${path}` : path,
      expiresAt,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.preAdd = async (req, res) => {
  const { role, name, gradYear, subject } = req.body;
  const schoolId = await resolveSchoolId(req, req.body.schoolId);
  const cleanName = typeof name === 'string' ? name.normalize('NFC').trim() : '';
  if (!cleanName) throw httpError(400, '이름을 입력해 주세요.');
  const year = Number(gradYear);
  if (role === 'STUDENT') {
    if (!Number.isInteger(year) || year < 1000 || year > 9999) throw httpError(400, '졸업년도를 입력해 주세요.');
    res.status(201).json(await AdminModel.preAddStudent(schoolId, cleanName, year));
  } else if (role === 'TEACHER') {
    res.status(201).json(await AdminModel.preAddTeacher(schoolId, cleanName, subject || null));
  } else {
    throw httpError(400, '역할이 올바르지 않습니다.');
  }
};

exports.getPersonLetters = async (req, res) => {
  const { role, id } = req.params;
  if (!['STUDENT', 'TEACHER'].includes(role)) throw httpError(400, '잘못된 역할입니다.');
  const schoolId = await resolveSchoolId(req, req.query.schoolId);
  res.json(await AdminModel.getPersonLetters(schoolId, role, Number(id)));
};

exports.notifyStudents = async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
  if (!title && !body) throw httpError(400, '알림 제목 또는 내용을 입력해 주세요.');
  const schoolId = await resolveSchoolId(req, req.body.schoolId);
  const { rows } = await pool.query('SELECT id FROM students WHERE school_id = $1', [schoolId]);
  const sent = await notify(
    rows.map((r) => ({ isStudent: true, id: r.id })),
    { title: title || '학교 알림', body, url: '/home' }
  );
  res.json({ status: 'SUCCESS', studentCount: rows.length, sent });
};
