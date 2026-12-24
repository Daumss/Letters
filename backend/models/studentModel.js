const pool = require('../config/db');

class StudentModel {
  static async findStudent(schoolId, gradYear, name) {
    const result = await pool.query(
      'SELECT id, terms FROM students WHERE school_id = $1 AND grad_year = $2 AND name = $3',
      [schoolId, gradYear, name]
    );
    return result.rows[0];
  }

  static async createStudent(schoolId, gradYear, name, isAdmin = false) {
    const result = await pool.query(
      'INSERT INTO students (school_id, grad_year, name, terms, is_admin) VALUES ($1, $2, $3, NOW(), $4) RETURNING id',
      [schoolId, gradYear, name, isAdmin]
    );
    return result.rows[0];
  }

  static async setTerms(id) {
    const result = await pool.query(
      'UPDATE students SET terms = NOW() WHERE id = $1 RETURNING id',
      [id]
    );
    return result.rows[0];
  }

  static async countBySchool(schoolId) {
    const result = await pool.query('SELECT COUNT(*)::int AS count FROM students WHERE school_id = $1', [schoolId]);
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

