import { createHash } from 'node:crypto';

export const SESSION_COOKIE = 'opendamoa_account_session';
export const LEGACY_ADMIN_COOKIE = 'opendamoa_admin_session';
export const SESSION_AGE_MS = 8 * 60 * 60 * 1000;
export const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const sessionCookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/', maxAge: SESSION_AGE_MS });
