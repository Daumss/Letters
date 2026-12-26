// 빈 DB에만 schema.sql을 적용한다. 테이블이 하나라도 있으면 아무것도 하지 않는다.
const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('init-db'))");
    const { rows } = await client.query("SELECT 1 FROM pg_tables WHERE schemaname = 'public' LIMIT 1");
    if (rows.length === 0) {
      // pg_dump의 psql 전용 명령(\restrict 등)은 서버로 보낼 수 없다.
      const sql = fs.readFileSync(path.join(__dirname, '../../schema.sql'), 'utf8').replace(/^\\.*$/gm, '');
      await client.query(sql);
      console.log('schema.sql 적용 완료.');
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    // schema.sql이 search_path를 바꾸므로 연결을 재사용하지 않는다.
    client.release(true);
    await pool.end();
  }
}

main().catch((err) => {
  console.error('DB 초기화 실패:', err);
  process.exit(1);
});
