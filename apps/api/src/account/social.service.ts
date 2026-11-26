import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { sessionHash } from '../admin/auth/auth.service';
import { ACCOUNT_SESSION_AGE_MS } from './account.service';
import { SocialOAuthService, type SocialProvider } from './social-oauth.service';
import { SocialRepository } from './social.repository';
import { EmailVerificationService } from './email-verification.service';
import { signupPolicyStatus } from './signup-policy';
import { consentVersions } from './legal-consent';

export const PENDING_SOCIAL_COOKIE = 'opendamoa_social_pending';
export const PENDING_SOCIAL_AGE_MS = 10 * 60 * 1000;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

function duplicateKey(error: unknown, key: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const mysql = error as { code?: string; errno?: number; sqlMessage?: string };
  return mysql.code === 'ER_DUP_ENTRY' && mysql.errno === 1062 && (mysql.sqlMessage ?? '').includes(key);
}

@Injectable()
export class SocialService {
  async signupStatus() { const status = signupPolicyStatus('social'); return { ...status, available: status.available && await this.repository.hasPublishedRequiredDocuments() }; }
  constructor(private readonly repository: SocialRepository, private readonly oauth: SocialOAuthService, private readonly emailVerification: EmailVerificationService) {}

  configured(provider: SocialProvider) { return this.oauth.configured(provider); }
  authorizationUrl(provider: SocialProvider, state: string) { return this.oauth.authorizationUrl(provider, state); }

  async finishOAuth(provider: SocialProvider, code: string, state: string) {
    const identity = await this.oauth.verifyCode(provider, code, state);
    const linked = await this.repository.findLinked(provider, identity.providerUserId);
    if (linked) {
      if (!['user', 'partner'].includes(linked.roleCode) || linked.memberType !== 'general' || linked.statusCode !== 'active') throw new UnauthorizedException('연결된 계정을 사용할 수 없습니다.');
      const token = randomBytes(32).toString('base64url');
      // 일반 계정 세션만 발급하며 관리자 세션과 사업체 권한은 변경하지 않는다.
      await this.repository.createLinkedSession(linked.idx, sessionHash(token), new Date(Date.now() + ACCOUNT_SESSION_AGE_MS));
      return { kind: 'linked' as const, token };
    }
    const token = randomBytes(32).toString('base64url');
    await this.repository.createPending(sessionHash(token), identity, new Date(Date.now() + PENDING_SOCIAL_AGE_MS));
    return { kind: 'pending' as const, token };
  }

  async pending(token: string | undefined) {
    if (!token || !tokenPattern.test(token)) throw new UnauthorizedException('간편 인증이 만료되었습니다. 다시 시도해 주세요.');
    const pending = await this.repository.findPending(sessionHash(token));
    if (!pending) throw new UnauthorizedException('간편 인증이 만료되었습니다. 다시 시도해 주세요.');
    return { provider: pending.provider, suggestedName: pending.suggestedName, suggestedEmail: pending.suggestedEmail };
  }

  async register(token: string | undefined, body: Record<string, unknown>, proofToken?: string) {
    await this.pending(token);
    // 승인된 필수 약관의 버전이 설정되기 전에는 동의 기록을 만들거나 가입을 허용하지 않는다.
    if (!(await this.signupStatus()).available) throw new ServiceUnavailableException('필수 약관 문서가 게시되지 않아 회원가입을 완료할 수 없습니다.');
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    if (displayName.length < 2 || displayName.length > 20) throw new BadRequestException('닉네임은 2~20자로 입력해 주세요.');
    if ((email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || email.length > 255) throw new BadRequestException('올바른 이메일 주소를 입력해 주세요.');
    if (body.termsAccepted !== true || body.privacyAccepted !== true) throw new BadRequestException('필수 약관에 동의해 주세요.');
    const sessionToken = randomBytes(32).toString('base64url');
    try {
      const account = await this.repository.register(sessionHash(token!), { email: email || null, displayName, marketing: body.marketingAccepted === true, versions: consentVersions(body.consentVersions) }, sessionHash(sessionToken), new Date(Date.now() + ACCOUNT_SESSION_AGE_MS), email ? this.emailVerification.requireToken(proofToken) : null);
      return { account, token: sessionToken };
    } catch (error) {
      if (error instanceof Error && error.message === 'EMAIL_NOT_VERIFIED') throw new BadRequestException('이메일 인증을 완료해 주세요.');
      if (error instanceof Error && error.message === 'REQUIRED_LEGAL_DOCUMENTS_UNPUBLISHED') throw new ServiceUnavailableException('필수 약관 문서가 게시되지 않았습니다.');
      if (error instanceof Error && error.message === 'LEGAL_DOCUMENTS_CHANGED') throw new BadRequestException('약관이 변경되었습니다. 새 문서를 확인하고 다시 동의해 주세요.');
      if (error instanceof Error && error.message === 'PENDING_EXPIRED') throw new UnauthorizedException('간편 인증이 만료되었습니다. 다시 시도해 주세요.');
      if (duplicateKey(error, 'uq_users_email')) throw new ConflictException('이미 등록된 이메일입니다. 기존 계정에 연결해 주세요.');
      if (duplicateKey(error, 'uq_users_display_name')) throw new ConflictException('이미 사용 중인 닉네임입니다.');
      if (duplicateKey(error, 'uq_user_social_provider_identity') || duplicateKey(error, 'uq_user_social_user_provider')) throw new ConflictException('이미 연결된 간편 계정입니다.');
      throw error;
    }
  }

  async link(token: string | undefined, userIdx: number, confirmed: unknown) {
    if (confirmed !== true) throw new BadRequestException('기존 계정 연결을 확인해 주세요.');
    await this.pending(token);
    try { await this.repository.link(sessionHash(token!), userIdx); }
    catch (error) {
      if (error instanceof Error && error.message === 'PENDING_EXPIRED') throw new UnauthorizedException('간편 인증이 만료되었습니다. 다시 시도해 주세요.');
      if (error instanceof Error && error.message === 'ACCOUNT_INACTIVE') throw new UnauthorizedException('계정을 사용할 수 없습니다.');
      if (duplicateKey(error, 'uq_user_social_provider_identity') || duplicateKey(error, 'uq_user_social_user_provider')) throw new ConflictException('이미 연결된 간편 계정입니다.');
      throw error;
    }
    return { status: 'linked' };
  }
}
