const crypto = require('crypto');

const ITERATIONS = 210000;
const KEYLEN = 64;
const DIGEST = 'sha512';
const MAX_BYTES = 1024;
const MIN_CODEPOINTS = 8;
const MAX_CODEPOINTS = 128;
const MESSAGE = '8자 이상, 문자·숫자·특수문자를 각각 1개 이상 포함해 주세요.';

function normalizePassword(raw) {
  if (typeof raw !== 'string') return null;
  const normalized = raw.normalize('NFC').trim();
  if (!normalized) return null;
  const codepoints = Array.from(normalized).length;
  if (codepoints < MIN_CODEPOINTS || codepoints > MAX_CODEPOINTS) return null;
  if (Buffer.byteLength(normalized, 'utf8') > MAX_BYTES) return null;
  if (!/\p{L}/u.test(normalized)) return null;
  if (!/\p{Nd}/u.test(normalized)) return null;
  if (!/[\p{P}\p{S}]/u.test(normalized)) return null;
  return normalized;
}

function hashPassword(raw) {
  const password = normalizePassword(raw);
  if (!password) {
    const err = new Error(MESSAGE);
    err.status = 400;
    throw err;
  }
  const salt = crypto.randomBytes(16).toString('base64');
  const hash = crypto.pbkdf2Sync(password, salt, ITERATIONS, KEYLEN, DIGEST).toString('base64');
  return `pbkdf2$${DIGEST}$${ITERATIONS}$${salt}$${hash}`;
}

function verifyPassword(raw, stored) {
  const password = normalizePassword(raw);
  if (!password || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2') return false;
  const [, digest, iterRaw, salt, expected] = parts;
  const iterations = Number(iterRaw);
  if (digest !== DIGEST || !Number.isInteger(iterations) || iterations < 100000 || !salt || !expected) return false;
  const actual = crypto.pbkdf2Sync(password, salt, iterations, Buffer.from(expected, 'base64').length, digest);
  const expectedBuf = Buffer.from(expected, 'base64');
  if (actual.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actual, expectedBuf);
}

function passwordError() {
  const err = new Error(MESSAGE);
  err.status = 400;
  return err;
}

module.exports = { normalizePassword, hashPassword, verifyPassword, passwordError, PASSWORD_MESSAGE: MESSAGE };
