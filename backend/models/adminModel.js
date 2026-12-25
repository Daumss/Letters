const pool = require('../config/db');

exports.getHeatmap = async (schoolId) => {
  const studentRows = (await pool.query(
    `SELECT s.id, s.name, s.grad_year, s.terms, s.is_admin,
            EXISTS (SELECT 1 FROM invitations i WHERE i.invited_from = s.id) AS is_invited,
            EXISTS (SELECT 1 FROM invitations i WHERE i.invited_from = s.id AND i.is_rejected) AS is_rejected,
            (SELECT COUNT(*)::int FROM letters l
             WHERE l.sender_id = s.id AND l.is_student = true) AS letter_count,
            (SELECT array_agg(l.id ORDER BY l.created_at DESC) FROM letters l
             WHERE l.sender_id = s.id AND l.is_student = true) AS letter_ids
     FROM students s
     WHERE s.school_id = $1
     ORDER BY s.grad_year DESC, s.name ASC`,
    [schoolId]
  )).rows;

  const teacherRows = (await pool.query(
    `SELECT t.id, t.name, t.subject, t.terms,
            (SELECT COUNT(*)::int FROM letter_recipients lr
             WHERE lr.recipient_id = t.id AND lr.is_student = false) AS received_count,
            (SELECT COUNT(*)::int FROM letters l
             WHERE l.sender_id = t.id AND l.is_student = false) AS reply_count
     FROM teachers t
     JOIN teacher_schools ts ON ts.teacher_id = t.id
     WHERE ts.school_id = $1
     ORDER BY t.subject, t.name`,
    [schoolId]
  )).rows;

  const students = studentRows.map((s) => {
    let status;
    if (!s.terms) {
      status = s.is_rejected ? 'REJECTED' : s.is_invited ? 'INVITED' : 'NOT_INVITED';
    } else {
      status = s.letter_count > 0 ? 'WRITTEN' : 'JOINED_NOT_WRITTEN';
    }
    return {
      role: 'STUDENT', id: s.id, name: s.name, gradYear: s.grad_year,
      isAdmin: s.is_admin, joined: Boolean(s.terms), status,
      letterCount: s.letter_count, letterIds: s.letter_ids || []
    };
  });

  const teachers = teacherRows.map((t) => ({
    role: 'TEACHER', id: t.id, name: t.name, subject: t.subject,
    joined: Boolean(t.terms),
    status: !t.terms ? 'NOT_INVITED' : t.received_count > 0 ? 'RECEIVED' : 'JOINED',
    receivedCount: t.received_count, replyCount: t.reply_count
  }));

  return { students, teachers };
};

exports.setAdmin = async (schoolId, studentId, value, client = pool) => {
  const { rows } = await client.query(
    'UPDATE students SET is_admin = $1 WHERE id = $2 AND school_id = $3 RETURNING id, name, is_admin',
    [value, studentId, schoolId]
  );
  return rows[0];
};

exports.preAddStudent = async (schoolId, name, gradYear) => {
  const { rows } = await pool.query(
    'INSERT INTO students (school_id, grad_year, name, terms) VALUES ($1, $2, $3, NULL) RETURNING id, name, grad_year',
    [schoolId, gradYear, name]
  );
  return rows[0];
};

exports.preAddTeacher = async (schoolId, name, subject) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'INSERT INTO teachers (name, subject, terms) VALUES ($1, $2, NULL) RETURNING id, name, subject',
      [name, subject]
    );
    await client.query(
      'INSERT INTO teacher_schools (teacher_id, school_id) VALUES ($1, $2)',
      [rows[0].id, schoolId]
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.getPersonLetters = async (schoolId, role, id) => {
  const isStudent = role === 'STUDENT';
  const { rows } = await pool.query(
    `SELECT id, title, created_at FROM letters
     WHERE sender_id = $1 AND is_student = $2 AND sender_school_id = $3
     ORDER BY created_at DESC`,
    [id, isStudent, schoolId]
  );
  return rows;
};
