import mysql from 'mysql2/promise';
import { hashPassword, isValidNewPassword } from '../src/admin/auth/password.ts';
import { createWithPublicCode } from '../src/public-code/public-code.ts';
import { normalizeLoginId } from '../src/admin/auth/login-id.ts';

const loginId = normalizeLoginId(process.env.BOOTSTRAP_ADMIN_LOGIN_ID);
const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa') throw new Error('Local OpenDamoa database target required');
if (!loginId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !isValidNewPassword(password)) throw new Error('A valid login ID and email are required; the password must be 8–20 characters');

const connection = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
try {
  const [admins] = await connection.execute("SELECT COUNT(*) AS count FROM users WHERE role_code = 'admin'");
  if (Number(admins[0].count) > 0) throw new Error('An administrator already exists');
  const [existing] = await connection.execute('SELECT idx FROM users WHERE login_id = ? OR email = ? LIMIT 1', [loginId, email]);
  if (existing.length) throw new Error('The configured login ID or email already exists');
  const passwordHash = await hashPassword(password);
  await createWithPublicCode('uq_users_user_code', async code => {
    await connection.execute('INSERT INTO users (user_code, login_id, email, password_hash, display_name, role_code, status_code) VALUES (?, ?, ?, ?, ?, ?, ?)', [code, loginId, email, passwordHash, '관리자', 'admin', 'active']);
  });
  process.stdout.write('Local administrator created.\n');
} catch {
  throw new Error('Administrator bootstrap failed; check configuration and existing accounts without printing credentials');
} finally {
  await connection.end();
}
