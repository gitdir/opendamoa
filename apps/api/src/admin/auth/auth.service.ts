import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AuthRepository } from './auth.repository';
import { verifyPassword } from './password';
import { normalizeLoginId } from './login-id';

export const SESSION_COOKIE = 'opendamoa_admin_session';
export const SESSION_AGE_MS = 8 * 60 * 60 * 1000;
export const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
const DUMMY_PASSWORD_HASH = `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`;

@Injectable()
export class AuthService {
  constructor(private readonly repository: AuthRepository) {}

  async login(loginIdInput: string, password: string) {
    const loginId = normalizeLoginId(loginIdInput);
    if (!loginId || !password || password.length > 1024) throw new UnauthorizedException('로그인 정보가 올바르지 않습니다.');
    const account = await this.repository.findByLoginId(loginId);
    // 역할·상태와 비밀번호를 모두 확인하며 실패 원인은 외부에 구분해 알리지 않는다.
    const passwordMatches = await verifyPassword(password, account?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!account || account.roleCode !== 'admin' || account.statusCode !== 'active' || !passwordMatches) throw new UnauthorizedException('로그인 정보가 올바르지 않습니다.');
    const token = randomBytes(32).toString('base64url');
    await this.repository.createSession(account.idx, sessionHash(token), new Date(Date.now() + SESSION_AGE_MS));
    return { token, admin: { userCode: account.userCode, loginId: account.loginId, displayName: account.displayName, email: account.email } };
  }

  async current(token: string | undefined) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new UnauthorizedException();
    const account = await this.repository.findSession(sessionHash(token));
    if (!account || account.roleCode !== 'admin' || account.statusCode !== 'active') throw new UnauthorizedException();
    return { userCode: account.userCode, loginId: account.loginId, displayName: account.displayName, email: account.email };
  }

  async logout(token: string | undefined): Promise<void> {
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) await this.repository.deleteSession(sessionHash(token));
  }
}
