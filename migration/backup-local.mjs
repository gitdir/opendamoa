import mysql from 'mysql2/promise';
import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa' || process.env.OLD_DB_NAME === process.env.DB_NAME) {
  throw new Error('로컬 대상 안전 조건이 일치하지 않습니다.');
}

const connection = await mysql.createConnection({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
}).catch(() => { throw new Error('로컬 DB 연결 실패'); });
try {
  const [tables] = await connection.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('legacy_sign_mappings', 'businesses', 'business_images', 'business_portfolios', 'business_portfolio_images', 'business_services')");
  if (tables.length !== 6) throw new Error('필수 로컬 테이블이 없습니다.');
  const [columns] = await connection.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'businesses' AND COLUMN_NAME = 'operational_status'");
  if (columns.length !== 1) throw new Error('마이그레이션 008 구조가 확인되지 않았습니다.');
  const [identity] = await connection.query('SELECT DATABASE() AS db_name, @@port AS port, @@version AS version');
  if (identity[0].db_name !== 'opendamoa' || Number(identity[0].port) !== 3306 || !String(identity[0].version).startsWith('8.4.')) throw new Error('예상하지 못한 DB 서버입니다.');
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'backups');
  await mkdir(directory, { recursive: true });
  const backup = path.join(directory, `opendamoa_${stamp}.sql`);
  // 비밀번호는 명령행이나 덤프에 넣지 않고 자식 프로세스 환경으로만 전달한다.
  const child = spawn('mysqldump.exe', [
    '--host=127.0.0.1', '--port=3306', `--user=${process.env.DB_USER}`,
    '--single-transaction', '--quick', '--skip-lock-tables', '--skip-add-drop-table',
    '--no-tablespaces', '--set-gtid-purged=OFF', '--default-character-set=utf8mb4',
    `--result-file=${backup}`, 'opendamoa',
  ], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, MYSQL_PWD: process.env.DB_PASSWORD } });
  let diagnostic = '';
  child.stderr.on('data', chunk => { diagnostic += chunk.toString('utf8').slice(0, 1000); });
  const code = await new Promise(resolve => child.on('close', resolve));
  if (code !== 0) {
    await rm(backup, { force: true });
    for (const key of ['DB_PASSWORD', 'DB_USER', 'DB_HOST', 'DB_NAME']) {
      if (process.env[key]) diagnostic = diagnostic.replaceAll(process.env[key], '[비공개]');
    }
    throw new Error(`로컬 DB 백업 실패 (코드 ${code}): ${diagnostic.slice(0, 400)}`);
  }
  const file = await stat(backup);
  const contents = await readFile(backup);
  if (file.size < 100 || !contents.includes(Buffer.from('CREATE TABLE `legacy_sign_mappings`'))) throw new Error('백업 파일 검증 실패');
  console.log(JSON.stringify({ backup, bytes: file.size, sha256: createHash('sha256').update(contents).digest('hex'), schema: 'opendamoa', mysql: '8.4' }));
} finally {
  await connection.end();
}
