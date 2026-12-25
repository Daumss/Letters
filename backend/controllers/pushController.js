const pool = require('../config/db');
const { publicKey, isAllowedPushEndpoint } = require('../bridge/push');
const { httpError } = require('../utils/http');

exports.getKey = (req, res) => {
  res.json({ publicKey });
};

exports.subscribe = async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
    throw httpError(400, '구독 정보가 올바르지 않습니다.');
  }
  if (typeof endpoint !== 'string' || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') {
    throw httpError(400, '구독 정보가 올바르지 않습니다.');
  }
  if (!isAllowedPushEndpoint(endpoint)) {
    throw httpError(400, '허용되지 않은 푸시 구독 주소입니다.');
  }
  await pool.query(
    `INSERT INTO push_subscriptions (user_role, user_id, endpoint, p256dh, auth)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (endpoint) DO UPDATE
     SET user_role = EXCLUDED.user_role, user_id = EXCLUDED.user_id,
         p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
    [req.user.role, req.user.id, endpoint, keys.p256dh.slice(0, 256), keys.auth.slice(0, 256)]
  );
  res.json({ status: 'SUCCESS' });
};

exports.unsubscribe = async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) throw httpError(400, 'endpoint가 필요합니다.');
  await pool.query(
    'DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_role = $2 AND user_id = $3',
    [endpoint, req.user.role, req.user.id]
  );
  res.json({ status: 'SUCCESS' });
};
