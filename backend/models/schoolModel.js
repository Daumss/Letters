const pool = require('../config/db');

exports.searchByName = async (query) => {
  const result = await pool.query(
    'SELECT id, name FROM schools WHERE name ILIKE $1 ORDER BY name ASC LIMIT 10',
    [`%${query}%`]
  );
  return result.rows;
};

exports.findByName = async (name) => {
  const result = await pool.query(
    'SELECT id, name FROM schools WHERE name = $1',
    [name]
  );
  return result.rows[0];
};

exports.findById = async (id) => {
  const result = await pool.query('SELECT id, name FROM schools WHERE id = $1', [id]);
  return result.rows[0];
};

exports.createSchool = async (name, client = pool) => {
  const result = await client.query(
    'INSERT INTO schools (name) VALUES ($1) RETURNING id, name',
    [name]
  );
  return result.rows[0];
};

exports.listAll = async () => {
  const result = await pool.query('SELECT id, name FROM schools ORDER BY name ASC');
  return result.rows;
};
