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
  for (const sub of rows) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        body
      );
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
      } else {
        console.error('푸시 전송 실패:', err.statusCode || err.message);
      }
    }
  }
  return rows.length;
};
