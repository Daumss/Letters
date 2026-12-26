const pool = require('../config/db');
const { hashToken } = require('../utils/tokens');

class InvitationModel {
  static async findByToken(token, client = pool) {
    const tokenHash = hashToken(token);
    const query = `
      SELECT
        i.id, i.school_id, i.student_id, i.invited_from, i.is_rejected,
        i.purpose, i.expires_at, i.used_at, i.created_by, i.target_student_id, i.target_teacher_id,
        s.name AS school_name,
        st.name AS inviter_name,
        tgt.name AS target_student_name,
        tgt.grad_year AS target_student_grad_year,
        tgt.terms AS target_student_terms,
        (tgt.password_hash IS NOT NULL) AS target_student_has_password,
        tt.name AS target_teacher_name,
        tt.subject AS target_teacher_subject,
        tt.terms AS target_teacher_terms
      FROM invitations i
      JOIN schools s ON i.school_id = s.id
      LEFT JOIN students st ON i.invited_from = st.id
      LEFT JOIN students tgt ON i.target_student_id = tgt.id
      LEFT JOIN teachers tt ON tt.id = i.target_teacher_id
      WHERE i.token_hash = $1
    `;
    const result = await client.query(query, [tokenHash]);
    return result.rows[0];
  }

  static async findByTokenForUpdate(client, token) {
    const tokenHash = hashToken(token);
    const query = `
      SELECT
        i.*, s.name AS school_name,
        tgt.name AS target_student_name, tgt.grad_year AS target_student_grad_year, tgt.terms AS target_student_terms, tgt.password_hash AS target_student_password_hash, tgt.auth_version AS target_student_auth_version,
        tt.name AS target_teacher_name, tt.subject AS target_teacher_subject, tt.terms AS target_teacher_terms, tt.auth_version AS target_teacher_auth_version
      FROM invitations i
      JOIN schools s ON i.school_id = s.id
      LEFT JOIN students tgt ON tgt.id = i.target_student_id
      LEFT JOIN teachers tt ON tt.id = i.target_teacher_id
      WHERE i.token_hash = $1
      FOR UPDATE OF i
    `;
    const result = await client.query(query, [tokenHash]);
    return result.rows[0];
  }

  static async markUsed(client, id) {
    const result = await client.query(
      `UPDATE invitations SET used_at = NOW(), is_rejected = false WHERE id = $1 AND used_at IS NULL RETURNING *`,
      [id]
    );
    return result.rows[0];
  }

  static async createInvite(arg1, arg2) {
    const client = arg2 ? arg1 : pool;
    const { schoolId, invitedFrom, tokenHash, expiresAt, purpose = 'invite', targetStudentId = null, targetTeacherId = null } = arg2 || arg1;
    const result = await client.query(
      `INSERT INTO invitations (school_id, invited_from, created_by, target_student_id, target_teacher_id, token_hash, purpose, expires_at)
       VALUES ($1, $2, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [schoolId, invitedFrom, targetStudentId, targetTeacherId, tokenHash, purpose, expiresAt]
    );
    return result.rows[0];
  }

  static async createPasswordReset(arg1, arg2) {
    const client = arg2 ? arg1 : pool;
    const { schoolId, createdBy, targetStudentId, tokenHash, expiresAt } = arg2 || arg1;
    const result = await client.query(
      `INSERT INTO invitations (school_id, created_by, target_student_id, token_hash, purpose, expires_at)
       VALUES ($1, $2, $3, $4, 'password_reset', $5)
       RETURNING id`,
      [schoolId, createdBy, targetStudentId, tokenHash, expiresAt]
    );
    return result.rows[0];
  }

  static async invalidateByIdForUser(arg1, arg2) {
    const client = arg2 ? arg1 : pool;
    const { id, schoolId, userId } = arg2 || arg1;
    const result = await client.query(
      `UPDATE invitations
       SET used_at = NOW(), is_rejected = true
       WHERE id = $1 AND school_id = $2 AND (invited_from = $3 OR created_by = $3)
         AND used_at IS NULL
       RETURNING id`,
      [id, schoolId, userId]
    );
    return result.rows[0];
  }

  static async listPendingForSchool(schoolId) {
    const result = await pool.query(
      `SELECT i.id, i.invited_from, i.purpose, i.target_student_id, i.target_teacher_id, i.expires_at, i.created_at,
              inv.name AS inviter_name,
              tgt.name AS target_student_name,
              tt.name AS target_teacher_name
       FROM invitations i
       LEFT JOIN students inv ON inv.id = i.invited_from
       LEFT JOIN students tgt ON tgt.id = i.target_student_id
       LEFT JOIN teachers tt ON tt.id = i.target_teacher_id
       WHERE i.school_id = $1 AND i.student_id IS NULL AND i.used_at IS NULL AND i.expires_at > NOW()
       ORDER BY i.created_at DESC
       LIMIT 100`,
      [schoolId]
    );
    return result.rows;
  }
}

module.exports = InvitationModel;
