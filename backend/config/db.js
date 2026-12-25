require('dotenv').config();
const { Pool } = require('pg');

const isProd = process.env.NODE_ENV === 'production';

function required(name) {
  const value = process.env[name];
  if (!value && isProd) {
    throw new Error(`${name} 환경변수가 필요합니다.`);
  }
  return value;
}

const pool = new Pool({
  user: process.env.DB_USER || (isProd ? required('DB_USER') : 'postgres'),
  password: process.env.DB_PASSWORD || (isProd ? required('DB_PASSWORD') : undefined),
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'letters',
  port: Number(process.env.DB_PORT || 5432),
});

module.exports = pool;
