const pool = require('../config/db');
const { isAllowedMediaName, toMediaUrl, toMediaName } = require('../bridge/upload');
const { httpError } = require('../utils/http');

const VISIBLE_SQL = `
  SELECT l.*
  FROM letters l
  WHERE (
    l.is_school_letter = true AND l.sender_school_id = $1
    OR $4 = true AND l.sender_school_id = $1
    OR l.is_student = $2 AND l.sender_id = $3
    OR EXISTS (
      SELECT 1 FROM letter_recipients lr
      WHERE lr.letter_id = l.id AND lr.is_student = $2 AND lr.recipient_id = $3
    )
  )
`;

function formatLetter(row, viewer) {
  return {
    ...row,
    contents: (row.contents || '').replace(/%name%/g, viewer.name),
    media: (row.media || []).map(toMediaUrl).filter(Boolean)
  };
}

exports.formatLetter = formatLetter;

exports.list = async (user) => {
  const result = await pool.query(
    `${VISIBLE_SQL} ORDER BY l.created_at DESC LIMIT 200`,
    [user.schoolId, user.role === 'STUDENT', user.id, Boolean(user.isAdmin)]
  );
  return result.rows.map((row) => formatLetter(row, user));
};

exports.findById = async (id, user) => {
  if (!Number.isInteger(Number(id))) return null;
  const result = await pool.query(
    `${VISIBLE_SQL} AND l.id = $5`,
    [user.schoolId, user.role === 'STUDENT', user.id, Boolean(user.isAdmin), Number(id)]
  );
  const row = result.rows[0];
  return row ? formatLetter(row, user) : null;
};

exports.findByIdRaw = async (id) => {
  if (!Number.isInteger(Number(id))) return null;
  const result = await pool.query('SELECT * FROM letters WHERE id = $1', [Number(id)]);
  return result.rows[0];
};

exports.create = async (user, data) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const isStudent = user.role === 'STUDENT';
    const isSchoolLetter = Boolean(user.isAdmin && data.isSchoolLetter);
    const media = Array.isArray(data.media) ? data.media.filter(isAllowedMediaName) : [];

    const { rows } = await client.query(
      `INSERT INTO letters
        (sender_id, sender_name, is_student, sender_school_id, sender_school_name,
         sender_graduation_year, title, contents, media, reply_to, is_school_letter)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        user.id, user.name, isStudent, user.schoolId, user.schoolName,
        user.gradYear || null, data.title || null, data.contents, media,
        data.replyTo || null, isSchoolLetter
      ]
    );
    const letter = rows[0];

    for (const r of data.recipients || []) {
      await client.query(
        `INSERT INTO letter_recipients (letter_id, recipient_id, recipient_name, is_student)
         VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [letter.id, r.id, r.name || '', Boolean(r.isStudent)]
      );
    }

    await client.query('COMMIT');
    return formatLetter(letter, user);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.update = async (id, user, { title, contents, media }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prev = await client.query('SELECT * FROM letters WHERE id = $1 FOR UPDATE', [id]);
    const row = prev.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return null;
    }
    await client.query(
      'INSERT INTO letter_edits (letter_id, title, contents) VALUES ($1,$2,$3)',
      [id, row.title, row.contents]
    );
    const cleanMedia = Array.isArray(media) ? media.map(toMediaName).filter(Boolean) : row.media;
    const { rows } = await client.query(
      `UPDATE letters SET title = $1, contents = $2, media = $3, deleted_edit_history = false WHERE id = $4 RETURNING *`,
      [title === undefined ? row.title : title, contents, cleanMedia, id]
    );
    await client.query('COMMIT');
    return formatLetter(rows[0], user);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.getEdits = async (id) => {
  const result = await pool.query(
    'SELECT id, edited_at, title, contents FROM letter_edits WHERE letter_id = $1 ORDER BY edited_at ASC',
    [id]
  );
  return result.rows;
};

exports.deleteEdits = async (id) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM letter_edits WHERE letter_id = $1', [id]);
    await client.query('UPDATE letters SET deleted_edit_history = true WHERE id = $1', [id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.getRecipients = async (letterId) => {
  const result = await pool.query(
    'SELECT recipient_id, recipient_name, is_student FROM letter_recipients WHERE letter_id = $1',
    [letterId]
  );
  return result.rows;
};

exports.getHome = async (user) => {
  const schoolLetters = (await pool.query(
    `SELECT * FROM letters WHERE is_school_letter = true AND sender_school_id = $1 ORDER BY created_at DESC LIMIT 10`,
    [user.schoolId]
  )).rows.map((row) => formatLetter(row, user));

  const isStudent = user.role === 'STUDENT';
  if (isStudent) {
    const written = await pool.query(
      `SELECT COUNT(DISTINCT l.id)::int AS letter_count,
              COUNT(DISTINCT CASE WHEN lr.is_student = false THEN lr.recipient_id END)::int AS teacher_count
       FROM letters l
       LEFT JOIN letter_recipients lr ON lr.letter_id = l.id
       WHERE l.is_student = true AND l.sender_id = $1`,
      [user.id]
    );
    const teachers = await pool.query(
      'SELECT COUNT(*)::int AS count FROM teacher_schools WHERE school_id = $1',
      [user.schoolId]
    );
    return {
      writtenLetterCount: written.rows[0].letter_count,
      writtenTeacherCount: written.rows[0].teacher_count,
      unwrittenTeacherCount: Math.max(0, teachers.rows[0].count - written.rows[0].teacher_count),
      schoolLetters
    };
  }

  const received = await pool.query(
    'SELECT COUNT(*)::int AS count FROM letter_recipients WHERE is_student = false AND recipient_id = $1',
    [user.id]
  );
  return { receivedCount: received.rows[0].count, schoolLetters };
};
