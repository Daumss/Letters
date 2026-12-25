const pool = require('../config/db');
const InvitationModel = require('./invitationModel');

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
    ? (await pool.query(
        `SELECT id, purpose, expires_at FROM invitations
         WHERE (invited_from = $1 OR created_by = $1) AND used_at IS NULL AND expires_at > NOW()
         ORDER BY id DESC LIMIT 1`,
        [user.id]
      )).rows
    : [];
  return {
    ...user,
    photo: photoBlob ? photoBlob.toString('base64') : null,
    activeInvitation: invitations[0] || null,
    pendingInvitations: await InvitationModel.listPendingForSchool(user.schoolId),
  };
};

exports.setSchoolIcon = async (schoolId, blob) => {
  await pool.query('UPDATE schools SET icon = $1 WHERE id = $2', [blob, schoolId]);
};

exports.getSchoolIcon = async (schoolId) => {
  const { rows } = await pool.query('SELECT icon FROM schools WHERE id = $1', [schoolId]);
  return rows[0] ? rows[0].icon : null;
};

exports.listPeople = async (user) => {
  const students = await pool.query(
    `SELECT s.id, s.name, s.grad_year, s.terms, s.is_admin,
            i.id AS invitation_id
     FROM students s
     LEFT JOIN invitations i ON i.student_id = s.id AND i.purpose = 'invite' AND i.used_at IS NULL
     WHERE s.school_id = $1
     ORDER BY s.grad_year DESC, s.name ASC`,
    [user.schoolId]
  );
  const pending = await InvitationModel.listPendingForSchool(user.schoolId);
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
      status: s.terms ? 'JOINED' : s.invitation_id ? 'INVITED' : 'NOT_INVITED',
      invitationId: s.invitation_id || null
    })),
    pendingInvitations: pending.map((i) => ({
      id: i.id, isRejected: false, inviterName: i.inviter_name, purpose: i.purpose,
      targetStudentName: i.target_student_name || null,
      expiresAt: i.expires_at
    })),
    teachers: teachers.rows.map((t) => ({
      id: t.id, name: t.name, subject: t.subject, joined: Boolean(t.terms)
    }))
  };
};
