const pool = require('../config/db');

class StudentModel {
  static async findStudents(schoolId, gradYear, name, client = pool) {
    const result = await client.query(
      `SELECT id, terms, password_hash, auth_version, is_admin
       FROM students WHERE school_id = $1 AND grad_year = $2 AND name = $3
       ORDER BY id ASC`,
      [schoolId, gradYear, name]
    );
    return result.rows;
  }

  static async findById(id, client = pool) {
    const result = await client.query(
      `SELECT s.*, sc.name AS school_name
       FROM students s JOIN schools sc ON sc.id = s.school_id
       WHERE s.id = $1`,
      [id]
    );
    return result.rows[0];
  }

  static async createStudent(client, { schoolId, gradYear, name, isAdmin = false, passwordHash = null }) {
    const result = await client.query(
      `INSERT INTO students (school_id, grad_year, name, terms, is_admin, password_hash, password_updated_at, auth_version)
       VALUES ($1, $2, $3, NOW(), $4, $5, $6, 0)
       RETURNING id`,
      [schoolId, gradYear, name, isAdmin, passwordHash, passwordHash ? new Date() : null]
    );
    return result.rows[0];
  }

  static async setTerms(id, client = pool) {
    const result = await client.query(
      'UPDATE students SET terms = NOW() WHERE id = $1 RETURNING id',
      [id]
    );
    return result.rows[0];
  }

  static async setPasswordIfEmpty(client, id, passwordHash) {
    const result = await client.query(
      `UPDATE students
       SET password_hash = $2, password_updated_at = NOW(), auth_version = auth_version + 1
       WHERE id = $1 AND password_hash IS NULL
       RETURNING id, auth_version`,
      [id, passwordHash]
    );
    return result.rows[0];
  }

  static async setPassword(client, id, passwordHash) {
    const result = await client.query(
      `UPDATE students
       SET password_hash = $2, password_updated_at = NOW(), auth_version = auth_version + 1
       WHERE id = $1
       RETURNING id, auth_version`,
      [id, passwordHash]
    );
    return result.rows[0];
  }

  static async bumpAuthVersion(client, id) {
    const result = await client.query(
      'UPDATE students SET auth_version = auth_version + 1 WHERE id = $1 RETURNING id, auth_version',
      [id]
    );
    return result.rows[0];
  }

  static async countBySchool(schoolId, client = pool) {
    const result = await client.query('SELECT COUNT(*)::int AS count FROM students WHERE school_id = $1', [schoolId]);
    return result.rows[0].count;
  }

  static async getDistinctGradYearsBySchool(schoolId) {
    const result = await pool.query(
      `
      SELECT DISTINCT grad_year
      FROM students
      WHERE school_id = $1
        AND grad_year IS NOT NULL
      ORDER BY grad_year DESC
      LIMIT 50
      `,
      [schoolId]
    );
    return result.rows.map((row) => row.grad_year);
  }
}

module.exports = StudentModel;
