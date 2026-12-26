const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const InvitationModel = require('../models/invitationModel');
const StudentModel = require('../models/studentModel');
const { hashPassword } = require('../utils/password');
const { setAuthCookie, normalizeText, audit, clearAuthCookie } = require('../bridge/security');
const { httpError } = require('../utils/http');

const getTerms = () => fs.readFileSync(path.join(__dirname, '../terms.txt'), 'utf8');
const parseGradYear = (raw) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1000 && n <= 9999 ? n : null;
};
const readToken = (req) => {
  const bodyToken = typeof req.body?.token === 'string' ? req.body.token : '';
  const headerToken = req.get('x-invitation-token') || '';
  return (bodyToken || headerToken).trim();
};

function validateLink(row) {
  if (!row) throw httpError(404, '유효하지 않거나 만료된 링크입니다.');
  if (row.used_at || row.is_rejected) throw httpError(409, '이미 사용되거나 무효화된 링크입니다.');
  if (new Date(row.expires_at).getTime() <= Date.now()) throw httpError(410, '만료된 링크입니다.');
}

exports.getInvitation = async (req, res) => {
  const row = await InvitationModel.findByToken(readToken(req));
  validateLink(row);
  const terms = (row.purpose === 'invite' || row.purpose === 'onboard') ? getTerms() : '';
  res.json({ invitation: row, terms });
};

exports.acceptInvitation = async (req, res) => {
  const token = readToken(req);
  const row = await InvitationModel.findByToken(token);
  validateLink(row);
  if (row.purpose !== 'invite' && row.purpose !== 'onboard') throw httpError(404, '초대장을 찾을 수 없습니다.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invite = await InvitationModel.findByTokenForUpdate(client, token);
    validateLink(invite);
    if (invite.purpose !== 'invite' && invite.purpose !== 'onboard') throw httpError(404, '초대장을 찾을 수 없습니다.');
    const school = await client.query('SELECT id FROM schools WHERE id = $1 FOR UPDATE', [invite.school_id]);
    if (!school.rows[0]) throw httpError(404, '학교를 찾을 수 없습니다.');

    // Onboard: pre-registered person, consent + password setup, auto login.
    if (invite.purpose === 'onboard') {
      if (invite.target_student_id) {
        const st = await client.query('SELECT id, terms, password_hash, auth_version FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE', [invite.target_student_id, invite.school_id]);
        const student = st.rows[0];
        if (!student) throw httpError(404, '대상 학생을 찾을 수 없습니다.');
        if (student.terms && student.password_hash) {
          await InvitationModel.markUsed(client, invite.id);
          await client.query('COMMIT');
          const csrf = setAuthCookie(res, req, { role: 'STUDENT', id: student.id, authVersion: student.auth_version || 0 });
          return res.json({ status: 'SUCCESS', csrf });
        }
        const passwordHash = hashPassword(req.body.password);
        let authVersion = student.auth_version || 0;
        if (!student.password_hash) {
          const updated = await StudentModel.setPasswordIfEmpty(client, student.id, passwordHash);
          if (updated) authVersion = updated.auth_version;
        }
        if (!student.terms) await StudentModel.setTerms(student.id, client);
        await client.query('UPDATE invitations SET student_id = $1 WHERE id = $2', [student.id, invite.id]);
        await InvitationModel.markUsed(client, invite.id);
        await client.query('COMMIT');
        const csrf = setAuthCookie(res, req, { role: 'STUDENT', id: student.id, authVersion });
        return res.json({ status: 'SUCCESS', csrf });
      }
      if (invite.target_teacher_id) {
        const tt = await client.query('SELECT id, terms, auth_version FROM teachers WHERE id = $1 FOR UPDATE', [invite.target_teacher_id]);
        const teacher = tt.rows[0];
        if (!teacher) throw httpError(404, '대상 선생님을 찾을 수 없습니다.');
        const inSchool = await client.query('SELECT 1 FROM teacher_schools WHERE teacher_id = $1 AND school_id = $2', [teacher.id, invite.school_id]);
        if (!inSchool.rowCount) throw httpError(404, '대상 선생님을 찾을 수 없습니다.');
        if (!teacher.terms) await client.query('UPDATE teachers SET terms = NOW() WHERE id = $1', [teacher.id]);
        await InvitationModel.markUsed(client, invite.id);
        await client.query('COMMIT');
        const csrf = setAuthCookie(res, req, { role: 'TEACHER', id: teacher.id, authVersion: teacher.auth_version || 0 });
        return res.json({ status: 'SUCCESS', csrf });
      }
      throw httpError(400, '대상 사용자가 지정되지 않은 링크입니다.');
    }

    const gradYear = parseGradYear(req.body.gradYear);
    const name = normalizeText(req.body.name, 17);
    if (!gradYear || !name) throw httpError(400, '졸업년도와 이름을 입력해 주세요.');
    const passwordHash = hashPassword(req.body.password);

    const students = await StudentModel.findStudents(invite.school_id, gradYear, name, client);
    if (students.some((s) => s.terms)) {
      throw httpError(409, '이미 가입된 학생입니다. 로그인해 주세요.');
    }
    if (students.length > 1) {
      throw httpError(409, '같은 정보의 계정이 여러 개입니다. 관리자에게 문의해 주세요.');
    }
    let student;
    if (students.length === 0) {
      const isFirst = (await StudentModel.countBySchool(invite.school_id, client)) === 0;
      const created = await StudentModel.createStudent(client, {
        schoolId: invite.school_id,
        gradYear,
        name,
        isAdmin: isFirst,
        passwordHash,
      });
      student = { id: created.id, auth_version: 0 };
    } else {
      if (students[0].password_hash) throw httpError(409, '이미 비밀번호가 설정된 계정입니다.');
      const updated = await StudentModel.setPasswordIfEmpty(client, students[0].id, passwordHash);
      if (!updated) throw httpError(409, '이미 비밀번호가 설정된 계정입니다.');
      await StudentModel.setTerms(students[0].id, client);
      student = { id: students[0].id, auth_version: updated.auth_version };
    }

    await client.query('UPDATE invitations SET student_id = $1 WHERE id = $2', [student.id, invite.id]);
    await InvitationModel.markUsed(client, invite.id);
    await client.query('COMMIT');
    const csrf = setAuthCookie(res, req, { role: 'STUDENT', id: student.id, authVersion: student.auth_version });
    return res.json({ status: 'SUCCESS', csrf });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.resetPassword = async (req, res) => {
  const token = readToken(req);
  const row = await InvitationModel.findByToken(token);
  validateLink(row);
  if (row.purpose !== 'password_reset' || !row.target_student_id) {
    throw httpError(404, '비밀번호 변경 링크를 찾을 수 없습니다.');
  }
  const passwordHash = hashPassword(req.body.password);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const link = await InvitationModel.findByTokenForUpdate(client, token);
    validateLink(link);
    if (link.purpose !== 'password_reset' || !link.target_student_id) {
      throw httpError(404, '비밀번호 변경 링크를 찾을 수 없습니다.');
    }
    const student = await client.query(
      'SELECT id, school_id FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE',
      [link.target_student_id, link.school_id]
    );
    if (!student.rows[0]) throw httpError(404, '대상 학생을 찾을 수 없습니다.');
    await StudentModel.setPassword(client, link.target_student_id, passwordHash);
    await InvitationModel.markUsed(client, link.id);
    await client.query('COMMIT');
    audit('password_reset_used', req, { studentId: link.target_student_id, schoolId: link.school_id });
    clearAuthCookie(res, req);
    return res.json({ status: 'SUCCESS' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports.validateLink = validateLink;
