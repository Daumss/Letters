const pool = require('../config/db');
const UserModel = require('../models/userModel');
const SchoolModel = require('../models/schoolModel');
const { singleImage, toProfileWebp } = require('../bridge/upload');
const { clearAuthCookie } = require('../bridge/security');
const { httpError } = require('../utils/http');

exports.getMe = async (req, res) => {
  res.json(await UserModel.getMe(req.user));
};

exports.uploadPhoto = async (req, res) => {
  singleImage(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: '이미지를 선택해 주세요.' });
    try {
      const webp = await toProfileWebp(req.file.buffer);
      await UserModel.setPhoto(req.user.role, req.user.id, webp);
      res.json({ photo: webp.toString('base64') });
    } catch {
      res.status(400).json({ error: '이미지 변환 실패' });
    }
  });
};

exports.getPhoto = async (req, res) => {
  const { role, id } = req.params;
  if (!['STUDENT', 'TEACHER'].includes(role)) return res.status(400).json({ error: '잘못된 역할입니다.' });
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return res.status(400).json({ error: '잘못된 사용자 ID입니다.' });
  const isOwner = req.user.role === role && req.user.id === numericId;
  let allowed = isOwner;
  if (!allowed && req.user.role === 'TEACHER' && role === 'STUDENT') {
    const check = await pool.query(
      `SELECT 1 FROM students s
       JOIN teacher_schools ts ON ts.school_id = s.school_id
       WHERE s.id = $1 AND ts.teacher_id = $2`,
      [numericId, req.user.id]
    );
    allowed = check.rowCount > 0;
  }
  if (!allowed) return res.status(403).json({ error: '사진 조회 권한이 없습니다.' });

  const blob = await UserModel.getPhoto(role, numericId);
  if (!blob) return res.status(404).json({ error: '사진이 없습니다.' });
  res.type('webp').send(blob);
};

exports.getSchoolIcon = async (req, res) => {
  const icon = await UserModel.getSchoolIcon(req.params.id);
  if (!icon) return res.status(404).json({ error: '학교 아이콘이 없습니다.' });
  res.type('webp').send(icon);
};

exports.uploadSchoolIcon = async (req, res) => {
  singleImage(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: '이미지를 선택해 주세요.' });
    try {
      let schoolId = req.user.schoolId;
      if (req.user.isGlobalAdmin && req.body && req.body.schoolId) {
        const raw = Number(req.body.schoolId);
        if (!Number.isInteger(raw) || raw <= 0) return res.status(400).json({ error: '학교 id가 올바르지 않습니다.' });
        const school = await SchoolModel.findById(raw);
        if (!school) return res.status(404).json({ error: '학교를 찾을 수 없습니다.' });
        schoolId = raw;
      }
      const webp = await toProfileWebp(req.file.buffer);
      await UserModel.setSchoolIcon(schoolId, webp);
      res.json({ status: 'SUCCESS' });
    } catch {
      res.status(400).json({ error: '이미지 변환 실패' });
    }
  });
};

exports.withdrawPreview = async (req, res) => {
  if (req.user.role !== 'STUDENT') return res.status(403).json({ error: '학생만 탈퇴할 수 있습니다.' });
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM students WHERE school_id = $1 AND id <> $2`,
    [req.user.schoolId, req.user.id]
  );
  const isLastStudent = rows[0].count === 0;
  res.json({ isLastStudent, schoolName: req.user.schoolName });
};

exports.withdraw = async (req, res) => {
  if (req.user.role !== 'STUDENT') return res.status(403).json({ error: '학생만 탈퇴할 수 있습니다.' });
  const deleteSchool = req.body.deleteSchool === true;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const school = await client.query('SELECT id FROM schools WHERE id = $1 FOR UPDATE', [req.user.schoolId]);
    if (!school.rows[0]) throw httpError(404, '학교를 찾을 수 없습니다.');
    const student = await client.query('SELECT id, is_admin FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE', [req.user.id, req.user.schoolId]);
    if (!student.rows[0]) throw httpError(404, '학생을 찾을 수 없습니다.');

    const counts = await client.query(
      `SELECT COUNT(*)::int AS student_count,
              COUNT(*) FILTER (WHERE is_admin)::int AS admin_count
       FROM students WHERE school_id = $1`,
      [req.user.schoolId]
    );
    const { student_count: studentCount, admin_count: adminCount } = counts.rows[0];
    const isLastStudent = studentCount === 1;

    if (deleteSchool && !isLastStudent) {
      throw httpError(409, '다른 학생이 있어 학교를 삭제할 수 없습니다. 다시 선택해 주세요.');
    }
    if (student.is_admin && !isLastStudent && adminCount === 1) {
      throw httpError(409, '다른 관리자를 지정한 뒤 탈퇴하세요.');
    }

    await client.query('DELETE FROM push_subscriptions WHERE user_role = $1 AND user_id = $2', ['STUDENT', req.user.id]);
    await client.query(
      `UPDATE invitations SET used_at = NOW(), is_rejected = true
       WHERE used_at IS NULL AND (created_by = $1 OR invited_from = $1 OR target_student_id = $1 OR student_id = $1)`,
      [req.user.id]
    );
    await client.query('DELETE FROM students WHERE id = $1', [req.user.id]);

    if (deleteSchool) {
      const teacherRows = await client.query(
        `SELECT t.id FROM teachers t
         WHERE EXISTS (SELECT 1 FROM teacher_schools ts WHERE ts.teacher_id = t.id AND ts.school_id = $1)
           AND (SELECT COUNT(*) FROM teacher_schools ts2 WHERE ts2.teacher_id = t.id) = 1`,
        [req.user.schoolId]
      );
      for (const t of teacherRows.rows) {
        await client.query('DELETE FROM push_subscriptions WHERE user_role = $2 AND user_id = $1', [t.id, 'TEACHER']);
        await client.query('DELETE FROM teachers WHERE id = $1', [t.id]);
      }
      await client.query(
        `DELETE FROM letters WHERE sender_school_id = $1`,
        [req.user.schoolId]
      );
      await client.query('DELETE FROM schools WHERE id = $1', [req.user.schoolId]);
    }
    await client.query('COMMIT');
    clearAuthCookie(res, req);
    return res.json({ status: 'SUCCESS', schoolDeleted: deleteSchool });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.deleteTeacherAccount = async (req, res) => {
  if (req.user.role !== 'TEACHER') return res.status(403).json({ error: '선생님만 삭제할 수 있습니다.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const teacher = await client.query('SELECT id FROM teachers WHERE id = $1 FOR UPDATE', [req.user.id]);
    if (!teacher.rows[0]) throw httpError(404, '선생님을 찾을 수 없습니다.');
    await client.query('DELETE FROM push_subscriptions WHERE user_role = $2 AND user_id = $1', [req.user.id, 'TEACHER']);
    await client.query('DELETE FROM teacher_schools WHERE teacher_id = $1', [req.user.id]);
    await client.query('DELETE FROM teachers WHERE id = $1', [req.user.id]);
    await client.query('COMMIT');
    clearAuthCookie(res, req);
    return res.json({ status: 'SUCCESS' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
