const pool = require('../config/db');

const PHOTO_SQL = {
  STUDENT: 'SELECT photo_blob FROM students WHERE id = $1',
  TEACHER: 'SELECT photo_blob FROM teachers WHERE id = $1'
};

const UPDATE_PHOTO_SQL = {
  STUDENT: 'UPDATE students SET photo_blob = $1 WHERE id = $2',
  TEACHER: 'UPDATE teachers SET photo_blob = $1 WHERE id = $2'
};

exports.getPhoto = async (role, id) => {
  const { rows } = await pool.query(PHOTO_SQL[role], [id]);
  return rows[0] ? rows[0].photo_blob : null;
};

exports.setPhoto = async (role, id, blob) => {
  await pool.query(UPDATE_PHOTO_SQL[role], [blob, id]);
};

exports.getMe = async (user) => {
  const photoBlob = await exports.getPhoto(user.role, user.id);
  const invitations = user.role === 'STUDENT'
    ? (await pool.query('SELECT id FROM invitations WHERE student_id = $1 OR invited_from = $1 ORDER BY id DESC', [user.id])).rows
    : [];
  return {
    ...user,
    photo: photoBlob ? photoBlob.toString('base64') : null,
    activeInvitation: invitations[0] || null
  };
};

exports.setSchoolIcon = async (schoolId, token) => {
  await pool.query('UPDATE schools SET icon = $1 WHERE id = $2', [token, schoolId]);
};

exports.listPeople = async (user) => {
  const students = await pool.query(
    `SELECT s.id, s.name, s.grad_year, s.terms, s.is_admin,
            i.id AS invitation_id, i.is_rejected
     FROM students s
     LEFT JOIN invitations i ON i.student_id = s.id
     WHERE s.school_id = $1
     ORDER BY s.grad_year DESC, s.name ASC`,
    [user.schoolId]
  );
  const pending = await pool.query(
    `SELECT i.id, i.invited_from, i.is_rejected, inv.name AS inviter_name
     FROM invitations i
     LEFT JOIN students inv ON inv.id = i.invited_from
     WHERE i.school_id = $1 AND i.student_id IS NULL
     ORDER BY i.created_at DESC`,
    [user.schoolId]
  );
  const teachers = await pool.query(
    `SELECT t.id, t.name, t.subject, t.terms
     FROM teachers t
     JOIN teacher_schools ts ON ts.teacher_id = t.id
     WHERE ts.school_id = $1
     ORDER BY t.subject, t.name`,
    [user.schoolId]
  );
  return {
    students: students.rows.map((s) => ({
      id: s.id, name: s.name, gradYear: s.grad_year, isAdmin: s.is_admin,
      status: s.terms ? 'JOINED' : s.is_rejected ? 'REJECTED' : s.invitation_id ? 'INVITED' : 'NOT_INVITED',
      invitationId: s.invitation_id
    })),
    pendingInvitations: pending.rows.map((i) => ({
      id: i.id, isRejected: i.is_rejected, inviterName: i.inviter_name
    })),
    teachers: teachers.rows.map((t) => ({
      id: t.id, name: t.name, subject: t.subject, joined: Boolean(t.terms)
    }))
  };
};
