const pool = require('../config/db');
const { isAllowedMediaName } = require('../bridge/upload');

function normalizeRecipients(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r) => r && Number.isInteger(Number(r.id)) && Number(r.id) > 0)
    .map((r) => ({
      id: Number(r.id),
      isStudent: Boolean(r.isStudent),
      name: typeof r.name === 'string' ? r.name : ''
    }));
}

exports.normalizeRecipients = normalizeRecipients;

exports.findByUser = async (userId) => {
  const result = await pool.query(
    `SELECT id, user_id, title, contents, media, recipients, is_school_letter, created_at
     FROM letter_drafts WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
};

exports.save = async (user, data) => {
  const media = Array.isArray(data.media) ? data.media.filter(isAllowedMediaName) : [];
  const recipients = normalizeRecipients(data.recipients);
  const isSchoolLetter = Boolean(user.isAdmin && data.isSchoolLetter);
  const { rows } = await pool.query(
    `INSERT INTO letter_drafts (user_id, title, contents, media, recipients, is_school_letter)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (user_id) DO UPDATE
     SET title = EXCLUDED.title,
         contents = EXCLUDED.contents,
         media = EXCLUDED.media,
         recipients = EXCLUDED.recipients,
         is_school_letter = EXCLUDED.is_school_letter
     RETURNING id, user_id, title, contents, media, recipients, is_school_letter, created_at`,
    [user.id, data.title ?? null, data.contents ?? '', media, recipients, isSchoolLetter]
  );
  return rows[0];
};

exports.remove = async (userId) => {
  await pool.query('DELETE FROM letter_drafts WHERE user_id = $1', [userId]);
};
