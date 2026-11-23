import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AuthRepository } from './auth.repository';
import { verifyPassword } from './password';
import { normalizeLoginId } from './login-id';
import { SESSION_COOKIE, SESSION_AGE_MS, sessionHash } from '../../account/session';

export { SESSION_COOKIE, SESSION_AGE_MS, sessionHash } from '../../account/session';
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

  private async activeAdmin(token: string | undefined) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const account = await this.repository.findSession(sessionHash(token));
    return account?.roleCode === 'admin' && account.statusCode === 'active' ? account : null;
  }

  async isAdminSession(token: string | undefined): Promise<boolean> {
    return Boolean(await this.activeAdmin(token));
  }

  async current(token: string | undefined) {
    const account = await this.activeAdmin(token);
    if (!account) throw new UnauthorizedException();
    return { userCode: account.userCode, loginId: account.loginId, displayName: account.displayName, email: account.email };
  }

  async logout(token: string | undefined): Promise<void> {
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) await this.repository.deleteSession(sessionHash(token));
  }
}
