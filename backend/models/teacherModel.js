const pool = require('../config/db');

class TeacherModel {
  static async findTeacher(schoolId, name, subject) {
    const query = `
      SELECT t.id, t.name, t.subject, t.terms, t.auth_version
      FROM teachers t
      JOIN teacher_schools ts ON t.id = ts.teacher_id
      WHERE ts.school_id = $1 AND t.name = $2 AND t.subject = $3
      ORDER BY t.id ASC
    `;
    const result = await pool.query(query, [schoolId, name, subject]);
    return result.rows;
  }

  static async findById(id, client = pool) {
    const result = await client.query('SELECT * FROM teachers WHERE id = $1', [id]);
    return result.rows[0];
  }

  static async setTerms(id, client = pool) {
    const result = await client.query(
      'UPDATE teachers SET terms = NOW() WHERE id = $1 RETURNING id',
      [id]
    );
    return result.rows[0];
  }

  static async createTeacher(client, schoolId, name, subject) {
    const teacherResult = await client.query(
      'INSERT INTO teachers (name, subject, terms, auth_version) VALUES ($1, $2, NOW(), 0) RETURNING id',
      [name, subject]
    );
    const teacherId = teacherResult.rows[0].id;

    await client.query(
      'INSERT INTO teacher_schools (teacher_id, school_id) VALUES ($1, $2)',
      [teacherId, schoolId]
    );
    return { id: teacherId };
  }

  static async getDistinctSubjectsBySchool(schoolId) {
    const result = await pool.query(
      `
      SELECT DISTINCT t.subject
      FROM teachers t
      JOIN teacher_schools ts ON t.id = ts.teacher_id
      WHERE ts.school_id = $1
        AND t.subject IS NOT NULL
        AND btrim(t.subject) <> ''
      ORDER BY t.subject ASC
      LIMIT 100
      `,
      [schoolId]
    );
    return result.rows.map((row) => row.subject);
  }
}

module.exports = TeacherModel;
