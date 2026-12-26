const pool = require('../config/db');
const { COOKIE_NAME, verifyAuthToken } = require('./security');

function readBearer(req) {
  const header = req.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(header);
  return m ? m[1] : null;
}

async function loadUser(role, id, schoolIdOverride) {
  if (role === 'STUDENT') {
    const { rows } = await pool.query(
      `SELECT s.id, s.name, s.school_id, s.grad_year, s.photo_url, s.is_admin, s.is_global_admin, s.terms, s.auth_version,
              sc.name AS school_name, (sc.icon IS NOT NULL) AS has_school_icon, sc.admin_settings
       FROM students s
       JOIN schools sc ON sc.id = s.school_id
       WHERE s.id = $1`,
      [id]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      role, id: row.id, name: row.name, schoolId: row.school_id,
      schoolName: row.school_name, hasSchoolIcon: Boolean(row.has_school_icon),
      isAdmin: row.is_admin, isGlobalAdmin: row.is_global_admin, gradYear: row.grad_year,
      photoUrl: row.photo_url, terms: row.terms, adminSettings: row.admin_settings,
      authVersion: row.auth_version || 0,
    };
  }

  if (role === 'TEACHER') {
    const requested = Number(schoolIdOverride);
    const { rows } = await pool.query(
      `SELECT t.id, t.name, t.subject, t.photo_url, t.terms, t.auth_version, t.is_global_admin,
              ts.school_id, sc.name AS school_name, (sc.icon IS NOT NULL) AS has_school_icon, sc.admin_settings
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
      schoolName: row.school_name, hasSchoolIcon: Boolean(row.has_school_icon),
      isAdmin: false, isGlobalAdmin: row.is_global_admin, subject: row.subject, photoUrl: row.photo_url,
      terms: row.terms, adminSettings: row.admin_settings,
      authVersion: row.auth_version || 0,
    };
  }
  return null;
}

exports.loadUser = loadUser;

async function resolveAuth(req) {
  const token = (req.cookies && req.cookies[COOKIE_NAME]) || readBearer(req);
  if (!token) return null;
  const payload = verifyAuthToken(token);
  const role = payload.role === 'STUDENT' || payload.role === 'TEACHER' ? payload.role : null;
  const id = Number(payload.id);
  if (!role || !Number.isInteger(id) || id <= 0) return null;
  const user = await loadUser(role, id, req.query.schoolId);
  if (!user) return null;
  if (Number(user.authVersion || 0) !== Number(payload.av || 0)) return null;
  return { user, auth: { role, id, csrf: payload.csrf || '' } };
}

exports.requireAuth = async (req, res, next) => {
  try {
    const resolved = await resolveAuth(req);
    if (!resolved) return res.status(401).json({ error: '로그인이 필요합니다.' });
    req.user = resolved.user;
    req.auth = resolved.auth;
    next();
  } catch (err) {
    if (err && (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')) {
      return res.status(401).json({ error: '세션이 만료되었습니다. 다시 로그인해 주세요.' });
    }
    next(err);
  }
};

exports.optionalAuth = async (req, _res, next) => {
  try {
    const resolved = await resolveAuth(req);
    if (resolved) {
      req.user = resolved.user;
      req.auth = resolved.auth;
    }
  } catch {
    // ignore bad token
  }
  next();
};

exports.requireAdmin = (req, res, next) => {
  if (!req.user || (!req.user.isAdmin && !req.user.isGlobalAdmin)) return res.status(403).json({ error: '관리자 권한이 필요합니다.' });
  next();
};
