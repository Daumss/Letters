const pool = require('../config/db');

function parseSession(value) {
  const match = /^(student|teacher)_(\d+)$/.exec(value || '');
  if (!match) return null;
  return { role: match[1].toUpperCase(), id: Number(match[2]) };
}

async function loadUser(role, id, schoolIdOverride) {
  if (role === 'STUDENT') {
    const { rows } = await pool.query(
      `SELECT s.id, s.name, s.school_id, s.grad_year, s.photo_url, s.is_admin, s.terms,
              sc.name AS school_name, sc.icon AS school_icon, sc.admin_settings
       FROM students s
       JOIN schools sc ON sc.id = s.school_id
       WHERE s.id = $1`,
      [id]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      role, id: row.id, name: row.name, schoolId: row.school_id,
      schoolName: row.school_name, schoolIcon: row.school_icon,
      isAdmin: row.is_admin, gradYear: row.grad_year,
      photoUrl: row.photo_url, terms: row.terms, adminSettings: row.admin_settings
    };
  }

  if (role === 'TEACHER') {
    const requested = Number(schoolIdOverride);
    const { rows } = await pool.query(
      `SELECT t.id, t.name, t.subject, t.photo_url, t.terms,
              ts.school_id, sc.name AS school_name, sc.icon AS school_icon, sc.admin_settings
       FROM teachers t
       JOIN teacher_schools ts ON ts.teacher_id = t.id
       JOIN schools sc ON sc.id = ts.school_id
       WHERE t.id = $1
       ORDER BY (ts.school_id = $2) DESC, ts.school_id ASC`,
      [id, Number.isInteger(requested) ? requested : -1]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      role, id: row.id, name: row.name, schoolId: row.school_id,
      schoolName: row.school_name, schoolIcon: row.school_icon,
      isAdmin: false, subject: row.subject, photoUrl: row.photo_url,
      terms: row.terms, adminSettings: row.admin_settings
    };
  }
  return null;
}

exports.parseSession = parseSession;
exports.loadUser = loadUser;

exports.requireAuth = async (req, res, next) => {
  const session = parseSession(req.cookies && req.cookies.user_session);
  if (!session) return res.status(401).json({ error: '로그인이 필요합니다.' });
  try {
    const user = await loadUser(session.role, session.id, req.query.schoolId);
    if (!user) return res.status(401).json({ error: '유효하지 않은 세션입니다.' });
    req.user = user;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '인증 확인 실패' });
  }
};

exports.requireAdmin = (req, res, next) => {
  if (!req.user || !req.user.isAdmin) return res.status(403).json({ error: '학교 관리자 권한이 필요합니다.' });
  next();
};
