const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const COOKIE_NAME = 'user_session';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const TICKET_MAX_AGE_S = 10 * 60;
const RESET_PURPOSES = new Set(['invite', 'password_reset']);

function getAuthSecret() {
  const secret = process.env.AUTH_TOKEN_SECRET || process.env.COOKIE_SECRET;
  if (!secret) {
    const err = new Error('AUTH_TOKEN_SECRET 환경변수가 필요합니다.');
    err.status = 500;
    throw err;
  }
  return secret;
}

function getPublicOrigin() {
  const raw = (process.env.PUBLIC_ORIGIN || '').trim();
  if (raw) return raw.replace(/\/+$/, '');
  return process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173';
}

function getAllowedOrigins() {
  const origins = new Set();
  const configured = (process.env.PUBLIC_ORIGIN || '')
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  for (const origin of configured) origins.add(origin);
  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }
  return origins;
}

function issueCsrf() {
  return crypto.randomBytes(24).toString('base64url');
}

function signAuthToken({ role, id, authVersion }) {
  const csrf = issueCsrf();
  const token = jwt.sign(
    { role, id: Number(id), av: Number(authVersion || 0), csrf },
    getAuthSecret(),
    { algorithm: 'HS512', expiresIn: '30d' }
  );
  return { token, csrf };
}

function verifyAuthToken(token) {
  return jwt.verify(token, getAuthSecret(), { algorithms: ['HS512'] });
}

function signTicket(payload) {
  return jwt.sign(payload, getAuthSecret(), { algorithm: 'HS512', expiresIn: TICKET_MAX_AGE_S });
}

function verifyTicket(token, expectedType) {
  if (!token || typeof token !== 'string') {
    const err = new Error('유효하지 않은 요청입니다. 다시 로그인해 주세요.');
    err.status = 400;
    throw err;
  }
  let payload;
  try {
    payload = jwt.verify(token, getAuthSecret(), { algorithms: ['HS512'] });
  } catch (e) {
    const err = new Error('요청이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.');
    err.status = 400;
    throw err;
  }
  if (expectedType && payload.type !== expectedType) {
    const err = new Error('유효하지 않은 요청입니다.');
    err.status = 400;
    throw err;
  }
  return payload;
}

function cookieOptions(req) {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = isProd || (req && req.secure === true);
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: MAX_AGE_MS,
  };
}

function clearAuthCookie(res, req) {
  const opts = cookieOptions(req);
  delete opts.maxAge;
  res.clearCookie(COOKIE_NAME, opts);
}

function setAuthCookie(res, req, payload) {
  const { token, csrf } = signAuthToken(payload);
  res.cookie(COOKIE_NAME, token, cookieOptions(req));
  return csrf;
}

function isWriteMethod(method) {
  return !['GET', 'HEAD', 'OPTIONS'].includes(String(method || 'GET').toUpperCase());
}

function sameOriginAllowed(req) {
  const origin = req.get('origin');
  if (!origin) return !isWriteMethod(req.method);
  const allowed = getAllowedOrigins();
  if (allowed.has(origin)) return true;
  const hostOrigin = `${req.protocol}://${req.get('host')}`;
  return allowed.size === 0 ? origin === hostOrigin : false;
}

function requireCsrf(req, res, next) {
  if (!isWriteMethod(req.method)) return next();
  if (!req.auth || !req.auth.csrf) return res.status(403).json({ error: 'CSRF 검증에 실패했습니다.' });
  const header = req.get('x-csrf-token');
  if (!header || header !== req.auth.csrf) {
    return res.status(403).json({ error: 'CSRF 검증에 실패했습니다.' });
  }
  next();
}

function requireOrigin(req, res, next) {
  if (!isWriteMethod(req.method)) return next();
  if (!sameOriginAllowed(req)) {
    return res.status(403).json({ error: '허용되지 않은 요청 출처입니다.' });
  }
  next();
}

function normalizeText(raw, max = 200) {
  if (typeof raw !== 'string') return '';
  const value = raw.normalize('NFC').trim();
  if (Array.from(value).length > max) return value.slice(0, max);
  return value;
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function audit(event, req, extra = {}) {
  const payload = {
    event,
    at: new Date().toISOString(),
    ip: clientIp(req),
    ...extra,
  };
  console.info('[audit]', JSON.stringify(payload));
}

function isResetPurpose(purpose) {
  return RESET_PURPOSES.has(purpose);
}

module.exports = {
  COOKIE_NAME,
  MAX_AGE_MS,
  getAuthSecret,
  getPublicOrigin,
  getAllowedOrigins,
  signAuthToken,
  verifyAuthToken,
  signTicket,
  verifyTicket,
  cookieOptions,
  clearAuthCookie,
  setAuthCookie,
  requireCsrf,
  requireOrigin,
  isWriteMethod,
  sameOriginAllowed,
  normalizeText,
  audit,
  isResetPurpose,
};
