const webpush = require('web-push');
const pool = require('../config/db');

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_CONTACT = process.env.VAPID_CONTACT || 'mailto:no-reply@localhost';
let configured = false;

if (PUBLIC_KEY && PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_CONTACT, PUBLIC_KEY, PRIVATE_KEY);
  configured = true;
}

exports.publicKey = PUBLIC_KEY || null;

function isPrivateHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host === '::1' || host === '0.0.0.0') return true;
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const parts = m.map(Number);
  if (parts.some((n) => n > 255)) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isAllowedPushEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') return false;
    if (url.username || url.password) return false;
    if (isPrivateHost(url.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

exports.isAllowedPushEndpoint = isAllowedPushEndpoint;

exports.notify = async (recipients, payload) => {
  if (!configured || !recipients.length) return 0;
  const conditions = [];
  const params = [];
  for (const r of recipients) {
    params.push(r.isStudent ? 'STUDENT' : 'TEACHER', r.id);
    conditions.push(`(user_role = $${params.length - 1} AND user_id = $${params.length})`);
  }
  const { rows } = await pool.query(
    `SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE ${conditions.join(' OR ')}`,
    params
  );
  const body = JSON.stringify(payload);
  let sent = 0;
  for (const sub of rows) {
    if (!isAllowedPushEndpoint(sub.endpoint)) {
      await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
      continue;
    }
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body,
        { TTL: 60, urgency: 'normal' }
      );
      sent += 1;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
      } else {
        console.error('푸시 전송 실패:', err.statusCode || err.message);
      }
    }
  }
  return sent;
};
