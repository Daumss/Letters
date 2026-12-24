const fs = require('fs');
const path = require('path');
const StudentModel = require('../models/studentModel');
const TeacherModel = require('../models/teacherModel');
const SchoolModel = require('../models/schoolModel');
const { parseSession, loadUser } = require('../bridge/auth');

const TEN_YEARS_MS = 315360000000;

exports.checkAuth = async (req, res) => {
  const session = parseSession(req.cookies && req.cookies.user_session);
  if (!session) return res.json({ hasCookie: false });
  try {
    const user = await loadUser(session.role, session.id);
    if (!user) return res.json({ hasCookie: false });
    res.json({ hasCookie: true, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '인증 확인 실패' });
  }
};

exports.searchSchools = async (req, res) => {
  const { query } = req.query;
  if (!query) return res.json([]);

  try {
    const schools = await SchoolModel.searchByName(query);
    res.json(schools);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '학교 검색 실패' });
  }
};

exports.login = async (req, res) => {
  const { role, schoolName, gradYear, name, subject } = req.body;

  try {
    let school = await SchoolModel.findByName(schoolName);
    let schoolId = school ? school.id : null;

    if (role === 'STUDENT') {
      let student = null;
      if (schoolId) {
        student = await StudentModel.findStudent(schoolId, gradYear, name);
      }

      if (student) {
        if (student.terms) {
          res.cookie('user_session', `student_${student.id}`, { httpOnly: true, maxAge: TEN_YEARS_MS });
          return res.json({ status: 'SUCCESS' });
        }
        req.session.pendingUser = { role, schoolName, schoolId, gradYear, name, existingId: student.id };
      } else {
        req.session.pendingUser = { role, schoolName, schoolId, gradYear, name };
      }

    } else if (role === 'TEACHER') {
      let teacher = null;
      if (schoolId) {
        teacher = await TeacherModel.findTeacher(schoolId, name, subject);
      }

      if (teacher) {
        if (teacher.terms) {
          res.cookie('user_session', `teacher_${teacher.id}`, { httpOnly: true, maxAge: TEN_YEARS_MS });
          return res.json({ status: 'SUCCESS' });
        }
        req.session.pendingUser = { role, schoolName, schoolId, name, subject, existingId: teacher.id };
      } else {
        req.session.pendingUser = { role, schoolName, schoolId, name, subject };
      }
    }

    const termsPath = path.join(__dirname, '../terms.txt');
    const terms = fs.readFileSync(termsPath, 'utf8');

    res.json({ status: 'REQUIRE_CONSENT', terms });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '로그인 처리 실패' });
  }
};

exports.consent = async (req, res) => {
  const pendingUser = req.session.pendingUser;

  if (!pendingUser) {
    return res.status(400).json({ error: '인증 세션이 만료되었습니다. 다시 시도해 주세요.' });
  }

  try {
    let sessionValue;
    let schoolId = pendingUser.schoolId;

    if (!schoolId) {
      const newSchool = await SchoolModel.createSchool(pendingUser.schoolName);
      schoolId = newSchool.id;
    }

    if (pendingUser.existingId) {
      if (pendingUser.role === 'STUDENT') {
        await StudentModel.setTerms(pendingUser.existingId);
      } else {
        await TeacherModel.setTerms(pendingUser.existingId);
      }
      sessionValue = `${pendingUser.role === 'STUDENT' ? 'student' : 'teacher'}_${pendingUser.existingId}`;
    } else if (pendingUser.role === 'STUDENT') {
      const isFirst = (await StudentModel.countBySchool(schoolId)) === 0;
      const newStudent = await StudentModel.createStudent(
        schoolId,
        pendingUser.gradYear,
        pendingUser.name,
        isFirst
      );
      sessionValue = `student_${newStudent.id}`;
    } else {
      const newTeacher = await TeacherModel.createTeacher(
        schoolId, 
        pendingUser.name, 
        pendingUser.subject
      );
      sessionValue = `teacher_${newTeacher.id}`;
    }

    req.session.destroy();
    res.cookie('user_session', sessionValue, { httpOnly: true, maxAge: TEN_YEARS_MS });
    res.json({ status: 'SUCCESS' });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '회원가입 처리 실패' });
  }
};

//로그아웃 처리
exports.logout = (req, res) => {
  try {
    // 1. user_session 쿠키 삭제
    res.clearCookie('user_session', { httpOnly: true });

    // 2. 세션이 존재하는 경우 세션 파괴
    if (req.session) {
      req.session.destroy(() => {});
    }

    res.json({ status: 'SUCCESS' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '로그아웃 처리 실패' });
  }
};

const parseSchoolId = (raw) => {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
};

exports.getGradYears = async (req, res) => {
  try {
    let schoolId = parseSchoolId(req.query.schoolId);
    if (!schoolId && req.query.schoolName) {
      const school = await SchoolModel.findByName(String(req.query.schoolName).trim());
      schoolId = school ? school.id : null;
    }
    if (!schoolId) return res.json([]);

    const years = await StudentModel.getDistinctGradYearsBySchool(schoolId);
    res.json(years);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '졸업년도 조회 실패' });
  }
};

exports.getSubjects = async (req, res) => {
  try {
    let schoolId = parseSchoolId(req.query.schoolId);
    if (!schoolId && req.query.schoolName) {
      const school = await SchoolModel.findByName(String(req.query.schoolName).trim());
      schoolId = school ? school.id : null;
    }
    if (!schoolId) return res.json([]);

    const subjects = await TeacherModel.getDistinctSubjectsBySchool(schoolId);
    res.json(subjects);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '과목 조회 실패' });
  }
};


