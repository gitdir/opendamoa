import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { SESSION_COOKIE, SESSION_AGE_MS, sessionHash } from './session';
import { AuthService } from '../admin/auth/auth.service';
import { normalizeLoginId } from '../admin/auth/login-id';
import { hashPassword, isValidNewPassword, verifyPassword } from '../admin/auth/password';
import { AccountRepository } from './account.repository';
import { EmailVerificationService } from './email-verification.service';
import { signupPolicyStatus } from './signup-policy';
import { consentVersions } from './legal-consent';

export const ACCOUNT_COOKIE = SESSION_COOKIE;
export const ACCOUNT_SESSION_AGE_MS = SESSION_AGE_MS;

@Injectable()
export class AccountService {
  constructor(private readonly repository: AccountRepository, private readonly emailVerification: EmailVerificationService, private readonly adminAuth: AuthService) {}

  async signupStatus() { const status = signupPolicyStatus('general'); return { ...status, available: status.available && await this.repository.hasPublishedRequiredDocuments() }; }

  async loginIdAvailability(value: unknown) {
    const loginId = normalizeLoginId(value);
    if (!loginId) throw new BadRequestException('아이디는 영문 소문자로 시작하고 영문 소문자, 숫자, 밑줄을 사용한 4–40자여야 합니다.');
    return { available: !(await this.repository.loginIdExists(loginId)) };
  }

  async register(body: Record<string, unknown>, proofToken?: string) {
    if (body.memberType !== undefined && body.memberType !== 'general') throw new BadRequestException('일반회원 가입 요청만 허용됩니다.');
    if (!(await this.signupStatus()).available) throw new ServiceUnavailableException('필수 약관 문서가 게시되지 않아 회원가입을 완료할 수 없습니다.');
    if (body.termsAccepted !== true || body.privacyAccepted !== true) throw new BadRequestException('필수 약관에 동의해 주세요.');
    const loginId = normalizeLoginId(body.loginId);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (!loginId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 || !displayName || displayName.length > 100 || !isValidNewPassword(body.password) || body.password !== body.confirmPassword) throw new BadRequestException('아이디, 이메일, 이름과 8–20자 비밀번호 확인을 확인하세요.');
    const proofHash = this.emailVerification.requireToken(proofToken);
    try { return { userCode: await this.repository.createUser(loginId, email, displayName, await hashPassword(body.password), body.marketingAccepted === true, proofHash, consentVersions(body.consentVersions)) }; }
    catch (error) { if (error instanceof Error && error.message === 'EMAIL_NOT_VERIFIED') throw new BadRequestException('이메일 인증을 완료해 주세요.'); if (error instanceof Error && error.message === 'REQUIRED_LEGAL_DOCUMENTS_UNPUBLISHED') throw new ServiceUnavailableException('필수 약관 문서가 게시되지 않았습니다.'); if (error instanceof Error && error.message === 'LEGAL_DOCUMENTS_CHANGED') throw new BadRequestException('약관이 변경되었습니다. 새 문서를 확인하고 다시 동의해 주세요.'); if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') throw new ConflictException('이미 사용 중인 아이디 또는 이메일입니다.'); throw error; }
  }

  async login(loginIdInput: string, password: string, memberType: unknown = 'general') {
    const loginId = normalizeLoginId(loginIdInput);
    if (!loginId || !password || password.length > 1024 || !['general', 'business'].includes(String(memberType))) throw new UnauthorizedException('로그인 정보가 올바르지 않습니다.');
    const account = await this.repository.findByLoginId(loginId);
    if (account?.roleCode === 'admin') {
      const { token, admin } = await this.adminAuth.login(loginIdInput, password);
      return { token, account: { ...admin, memberType: null, roleCode: 'admin' } };
    }
    const valid = account?.passwordHash ? await verifyPassword(password, account.passwordHash) : false;
    if (!account || !['user', 'partner'].includes(account.roleCode) || account.memberType !== memberType || !valid) throw new UnauthorizedException('로그인 정보가 올바르지 않습니다. 선택한 회원 유형과 로그인 정보를 확인해 주세요.');
    if (account.memberType === 'business') {
      if (account.statusCode !== 'active') throw new UnauthorizedException('이용이 제한된 계정입니다. 관리자에게 문의해 주세요.');
      const approval = await this.repository.businessApprovalStatus(account.idx);
      if (approval === 'pending') throw new UnauthorizedException('사업자회원 승인 심사 중입니다. 승인 완료 후 로그인할 수 있습니다.');
      if (approval === 'rejected') throw new UnauthorizedException('사업자회원 가입 신청이 반려되었습니다. 자세한 내용은 관리자에게 문의해 주세요.');
      if (approval !== 'approved') throw new UnauthorizedException('사업자회원 승인 후 로그인할 수 있습니다.');
    } else if (account.statusCode !== 'active') throw new UnauthorizedException('로그인 정보가 올바르지 않습니다. 선택한 회원 유형과 로그인 정보를 확인해 주세요.');
    const token = randomBytes(32).toString('base64url');
    await this.repository.createSession(account.idx, sessionHash(token), new Date(Date.now() + ACCOUNT_SESSION_AGE_MS));
    return { token, account: { userCode: account.userCode, loginId: account.loginId, displayName: account.displayName, memberType: account.memberType } };
  }

  async current(token: string | undefined) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new UnauthorizedException();
    const account = await this.repository.findSession(sessionHash(token));
    if (!account || !['user', 'partner', 'admin'].includes(account.roleCode) || account.statusCode !== 'active') throw new UnauthorizedException();
    if (account.memberType === 'business' && await this.repository.businessApprovalStatus(account.idx) !== 'approved') throw new UnauthorizedException();
    return { userIdx: account.idx, userCode: account.userCode, loginId: account.loginId, displayName: account.displayName, memberType: account.memberType, roleCode: account.roleCode };
  }

  async logout(token: string | undefined) { if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) await this.repository.deleteSession(sessionHash(token)); }

  async memberProfile(userIdx: number) {
    const profile = await this.repository.memberProfile(userIdx);
    if (!profile) throw new UnauthorizedException();
    return { loginId: profile.loginId, displayName: profile.displayName, email: profile.email, memberType: profile.memberType, hasPassword: Boolean(profile.hasPassword), marketingAccepted: Boolean(profile.marketingAcceptedAt), marketingAcceptedAt: profile.marketingAcceptedAt, marketingWithdrawnAt: profile.marketingWithdrawnAt, marketingDocumentVersion: profile.marketingDocumentVersion };
  }

  async updateMarketingConsent(userIdx: number, body: Record<string, unknown>) {
    if (typeof body.accepted !== 'boolean') throw new BadRequestException('마케팅 수신 동의 값을 확인해 주세요.');
    return this.repository.changeMarketingConsent(userIdx, body.accepted);
  }

  async updateMemberProfile(userIdx: number, body: Record<string, unknown>, proofToken?: string) {
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!displayName || displayName.length > 100 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || email.length > 255) throw new BadRequestException('닉네임과 이메일을 확인해 주세요.');
    const proofHash = proofToken ? this.emailVerification.requireToken(proofToken) : null;
    try { await this.repository.updateMemberProfile(userIdx, displayName, email || null, proofHash); }
    catch (error) {
      if (error instanceof Error && error.message === 'EMAIL_NOT_VERIFIED') throw new BadRequestException('이메일 인증을 완료해 주세요.');
      if (error instanceof Error && error.message === 'EMAIL_REQUIRED') throw new BadRequestException('이메일을 입력해 주세요.');
      if (error instanceof Error && error.message === 'ACCOUNT_INACTIVE') throw new UnauthorizedException();
      const mysql = error as { code?: string; sqlMessage?: string } | null;
      if (mysql?.code === 'ER_DUP_ENTRY' && mysql.sqlMessage?.includes('uq_users_email')) throw new ConflictException('이미 사용 중인 이메일입니다.');
      if (mysql?.code === 'ER_DUP_ENTRY' && mysql.sqlMessage?.includes('uq_users_display_name')) throw new ConflictException('이미 사용 중인 닉네임입니다.');
      throw error;
    }
    return this.memberProfile(userIdx);
  }

  async changeMemberPassword(userIdx: number, body: Record<string, unknown>) {
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = body.newPassword;
    if (!currentPassword || currentPassword.length > 1024 || !isValidNewPassword(newPassword) || newPassword !== body.confirmPassword) throw new BadRequestException('현재 비밀번호와 8–20자 새 비밀번호를 확인해 주세요.');
    const currentHash = await this.repository.memberPasswordHash(userIdx);
    // 소셜 전용 계정은 현재 비밀번호가 없으므로 이 변경 경로로 임의의 비밀번호를 만들지 않는다.
    if (!currentHash) throw new BadRequestException('비밀번호 설정 기능을 준비 중입니다.');
    if (!await verifyPassword(currentPassword, currentHash)) throw new UnauthorizedException('현재 비밀번호가 올바르지 않습니다.');
    const changed = await this.repository.replaceMemberPassword(userIdx, currentHash, await hashPassword(newPassword));
    if (!changed) throw new ConflictException('비밀번호가 변경되었습니다. 다시 시도해 주세요.');
    return { status: 'updated' };
  }

  memberSocialProviders(userIdx: number) { return this.repository.memberSocialProviders(userIdx); }
  memberBusinesses(userIdx: number) { return this.repository.memberBusinesses(userIdx); }
  memberApplications(userIdx: number) { return this.repository.memberApplications(userIdx); }
}
