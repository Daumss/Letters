const pool = require('../config/db');
const { publicKey } = require('../bridge/push');

exports.getKey = (req, res) => {
  res.json({ publicKey });
};

exports.subscribe = async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys || !keys.p256dh || !keys.auth) {
    return res.status(400).json({ error: '구독 정보가 올바르지 않습니다.' });
  }
  try {
    await pool.query(
      `INSERT INTO push_subscriptions (user_role, user_id, endpoint, p256dh, auth)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (endpoint) DO UPDATE
       SET user_role = EXCLUDED.user_role, user_id = EXCLUDED.user_id,
           p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
      [req.user.role, req.user.id, endpoint, keys.p256dh, keys.auth]
    );
    res.json({ status: 'SUCCESS' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '푸시 구독 실패' });
  }
};

exports.unsubscribe = async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) return res.status(400).json({ error: 'endpoint가 필요합니다.' });
  try {
    await pool.query(
      'DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_role = $2 AND user_id = $3',
      [endpoint, req.user.role, req.user.id]
    );
    res.json({ status: 'SUCCESS' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '푸시 해제 실패' });
  }
};
