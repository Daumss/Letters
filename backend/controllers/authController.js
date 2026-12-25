const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const StudentModel = require('../models/studentModel');
const TeacherModel = require('../models/teacherModel');
const SchoolModel = require('../models/schoolModel');
const { hashPassword, verifyPassword } = require('../utils/password');
const { signTicket, verifyTicket, setAuthCookie, clearAuthCookie, normalizeText, audit } = require('../bridge/security');
const { httpError } = require('../utils/http');

const getTerms = () => fs.readFileSync(path.join(__dirname, '../terms.txt'), 'utf8');
const parseGradYear = (raw) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null;
};
const parseId = (raw) => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

exports.checkAuth = async (req, res) => {
  if (!req.user) return res.json({ hasCookie: false });
  res.json({ hasCookie: true, user: req.user, csrf: req.auth.csrf });
};

exports.login = async (req, res) => {
  const role = req.body.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const schoolName = normalizeText(req.body.schoolName, 22);
  const name = normalizeText(req.body.name, 17);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!schoolName || !name) throw httpError(400, '학교명과 이름을 입력해 주세요.');

  const school = await SchoolModel.findByName(schoolName);

  if (role === 'STUDENT') {
    const gradYear = parseGradYear(req.body.gradYear);
    if (!gradYear) throw httpError(400, '졸업년도를 올바르게 입력해 주세요.');

    if (!school) {
      const ticket = signTicket({ type: 'consent', role: 'STUDENT', schoolName, gradYear, name, createSchool: true });
      return res.json({ status: 'REQUIRE_CONSENT', terms: getTerms(), ticket });
    }

    const students = await StudentModel.findStudents(school.id, gradYear, name);
    const blank = students.filter((s) => !s.password_hash);

    if (students.length === 1 && blank.length === 1) {
      const ticket = signTicket({ type: 'first_password', studentId: blank[0].id, schoolId: school.id });
      return res.json({ status: 'REQUIRE_PASSWORD_SETUP', ticket });
    }

    if (students.length === 0) {
      const ticket = signTicket({ type: 'consent', role: 'STUDENT', schoolId: school.id, schoolName: school.name, gradYear, name, createSchool: false });
      return res.json({ status: 'REQUIRE_CONSENT', terms: getTerms(), ticket });
    }

    if (!password) return res.status(401).json({ error: '비밀번호를 입력해 주세요.' });

    const matches = students.filter((s) => s.password_hash && verifyPassword(password, s.password_hash));
    if (matches.length !== 1) {
      audit('login_failed', req, { role, schoolId: school.id });
      return res.status(401).json({ error: '로그인 정보가 올바르지 않습니다.' });
    }
    const student = matches[0];
    const csrf = setAuthCookie(res, req, { role, id: student.id, authVersion: student.auth_version });
    return res.json({ status: 'SUCCESS', csrf });
  }

  const subject = normalizeText(req.body.subject, 20);
  if (!subject) throw httpError(400, '담당 과목을 입력해 주세요.');
  if (!school) {
    return res.status(400).json({ error: '존재하지 않는 학교입니다. 학생 첫 가입으로 학교를 만들어 주세요.' });
  }
  const teachers = await TeacherModel.findTeacher(school.id, name, subject);
  if (teachers.length > 1) {
    return res.status(409).json({ error: '동일한 정보의 선생님 계정이 여러 개입니다. 관리자에게 문의해 주세요.' });
  }
  const existing = teachers[0];
  if (existing) {
    if (!existing.terms) {
      const ticket = signTicket({ type: 'consent', role: 'TEACHER', existingId: existing.id, schoolId: school.id, name, subject });
      return res.json({ status: 'REQUIRE_CONSENT', terms: getTerms(), ticket });
    }
    const csrf = setAuthCookie(res, req, { role, id: existing.id, authVersion: existing.auth_version });
    return res.json({ status: 'SUCCESS', csrf });
  }
  const ticket = signTicket({ type: 'consent', role: 'TEACHER', schoolId: school.id, name, subject });
  return res.json({ status: 'REQUIRE_CONSENT', terms: getTerms(), ticket });
};

exports.setupPassword = async (req, res) => {
  const data = verifyTicket(req.body.ticket, 'first_password');
  const studentId = parseId(data.studentId);
  if (!studentId) throw httpError(400, '유효하지 않은 요청입니다.');
  const passwordHash = hashPassword(req.body.password);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id, password_hash FROM students WHERE id = $1 FOR UPDATE',
      [studentId]
    );
    const student = rows[0];
    if (!student) throw httpError(404, '학생을 찾을 수 없습니다.');
    if (student.password_hash) throw httpError(409, '이미 비밀번호가 설정되었습니다.');
    const updated = await StudentModel.setPasswordIfEmpty(client, studentId, passwordHash);
    await client.query('COMMIT');
    const csrf = setAuthCookie(res, req, { role: 'STUDENT', id: studentId, authVersion: updated.auth_version });
    return res.json({ status: 'SUCCESS', csrf });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.consent = async (req, res) => {
  const data = verifyTicket(req.body.ticket, 'consent');

  if (data.role === 'TEACHER') {
    const schoolId = parseId(data.schoolId);
    const existingId = data.existingId ? parseId(data.existingId) : null;
    if (!schoolId) throw httpError(400, '유효하지 않은 요청입니다.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const school = await client.query('SELECT id FROM schools WHERE id = $1 FOR UPDATE', [schoolId]);
      if (!school.rows[0]) throw httpError(404, '학교를 찾을 수 없습니다.');

      if (existingId) {
        const teacher = await client.query('SELECT id, auth_version, terms FROM teachers WHERE id = $1 FOR UPDATE', [existingId]);
        if (!teacher.rows[0]) throw httpError(404, '선생님을 찾을 수 없습니다.');
        if (!teacher.rows[0].terms) await TeacherModel.setTerms(existingId, client);
        await client.query('COMMIT');
        const csrf = setAuthCookie(res, req, { role: 'TEACHER', id: existingId, authVersion: teacher.rows[0].auth_version });
        return res.json({ status: 'SUCCESS', csrf });
      }

      const teacher = await TeacherModel.createTeacher(client, schoolId, data.name, data.subject);
      const row = await TeacherModel.findById(teacher.id, client);
      await client.query('COMMIT');
      const csrf = setAuthCookie(res, req, { role: 'TEACHER', id: teacher.id, authVersion: row.auth_version });
      return res.json({ status: 'SUCCESS', csrf });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (data.role === 'STUDENT') {
    const gradYear = parseGradYear(data.gradYear);
    const name = normalizeText(data.name, 17);
    const schoolName = normalizeText(data.schoolName, 22);
    if (!gradYear || !name || !schoolName) throw httpError(400, '유효하지 않은 요청입니다.');
    const passwordHash = hashPassword(req.body.password);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [schoolName]);
      let schoolId = parseId(data.schoolId);
      let school = null;
      if (schoolId) {
        const found = await client.query('SELECT id, name FROM schools WHERE id = $1 FOR UPDATE', [schoolId]);
        school = found.rows[0] || null;
      } else {
        const found = await client.query('SELECT id, name FROM schools WHERE name = $1 FOR UPDATE', [schoolName]);
        school = found.rows[0] || null;
        if (!school && data.createSchool) {
          school = await SchoolModel.createSchool(schoolName, client);
        }
      }
      if (!school) throw httpError(404, '학교를 찾을 수 없습니다.');
      schoolId = school.id;

      const students = await StudentModel.findStudents(schoolId, gradYear, name, client);
      if (students.some((s) => s.terms)) throw httpError(409, '이미 가입된 학생입니다. 로그인해 주세요.');

      let studentId;
      let authVersion = 0;
      if (students.length === 0) {
        const isFirst = (await StudentModel.countBySchool(schoolId, client)) === 0;
        const created = await StudentModel.createStudent(client, { schoolId, gradYear, name, isAdmin: isFirst, passwordHash });
        studentId = created.id;
      } else if (students.length === 1 && !students[0].password_hash) {
        const updated = await StudentModel.setPasswordIfEmpty(client, students[0].id, passwordHash);
        if (!updated) throw httpError(409, '이미 비밀번호가 설정되었습니다.');
        studentId = students[0].id;
        authVersion = updated.auth_version;
      } else {
        throw httpError(409, '같은 정보의 계정이 여러 개입니다. 관리자에게 문의해 주세요.');
      }

      await client.query('COMMIT');
      const csrf = setAuthCookie(res, req, { role: 'STUDENT', id: studentId, authVersion });
      return res.json({ status: 'SUCCESS', csrf });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  throw httpError(400, '유효하지 않은 요청입니다.');
};

exports.changePassword = async (req, res) => {
  if (req.user.role !== 'STUDENT') return res.status(403).json({ error: '학생만 비밀번호를 변경할 수 있습니다.' });
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const passwordHash = hashPassword(req.body.newPassword);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT password_hash FROM students WHERE id = $1 FOR UPDATE', [req.user.id]);
    if (!current.rows[0] || !current.rows[0].password_hash || !verifyPassword(currentPassword, current.rows[0].password_hash)) {
      throw httpError(400, '현재 비밀번호가 올바르지 않습니다.');
    }
    const updated = await StudentModel.setPassword(client, req.user.id, passwordHash);
    await client.query('COMMIT');
    const csrf = setAuthCookie(res, req, { role: 'STUDENT', id: req.user.id, authVersion: updated.auth_version });
    return res.json({ status: 'SUCCESS', csrf });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.logout = async (req, res) => {
  if (req.user.role === 'STUDENT') {
    await StudentModel.bumpAuthVersion(pool, req.user.id);
  } else {
    await pool.query('UPDATE teachers SET auth_version = auth_version + 1 WHERE id = $1', [req.user.id]);
  }
  clearAuthCookie(res, req);
  return res.json({ status: 'SUCCESS' });
};

exports.searchSchools = async (req, res) => {
  const query = normalizeText(req.query.query, 22);
  if (!query) return res.json([]);
  res.json(await SchoolModel.searchByName(query));
};

const parseSchoolId = (raw) => {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
};

exports.getGradYears = async (req, res) => {
  let schoolId = parseSchoolId(req.query.schoolId);
  if (!schoolId && req.query.schoolName) {
    const school = await SchoolModel.findByName(normalizeText(req.query.schoolName, 22));
    schoolId = school ? school.id : null;
  }
  if (!schoolId) return res.json([]);
  res.json(await StudentModel.getDistinctGradYearsBySchool(schoolId));
};

exports.getSubjects = async (req, res) => {
  let schoolId = parseSchoolId(req.query.schoolId);
  if (!schoolId && req.query.schoolName) {
    const school = await SchoolModel.findByName(normalizeText(req.query.schoolName, 22));
    schoolId = school ? school.id : null;
  }
  if (!schoolId) return res.json([]);
  res.json(await TeacherModel.getDistinctSubjectsBySchool(schoolId));
};
