import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sessionHash } from '../admin/auth/auth.service';
import { ACCOUNT_SESSION_AGE_MS } from '../account/account.service';
import { normalizeLoginId } from '../admin/auth/login-id';
import { hashPassword, isValidNewPassword } from '../admin/auth/password';
import { BusinessMembershipRepository } from './business-membership.repository';
import { EmailVerificationService } from '../account/email-verification.service';

type Certificate = { buffer: Buffer; originalname: string; mimetype: string; size: number };
const privateDirectory = join(__dirname, '../../private/certificates');
const types = [
  { mime: 'application/pdf', ext: 'pdf', matches: (b: Buffer) => b.subarray(0, 5).toString() === '%PDF-' },
  { mime: 'image/jpeg', ext: 'jpg', matches: (b: Buffer) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', matches: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
] as const;

@Injectable()
export class BusinessMembershipService {
  constructor(private readonly repository: BusinessMembershipRepository, private readonly emailVerification: EmailVerificationService) {}

  signupAvailable() { return process.env.BUSINESS_SIGNUP_ENABLED === 'true' && !!process.env.TERMS_POLICY_VERSION && !!process.env.PRIVACY_POLICY_VERSION && !!process.env.BUSINESS_PRIVACY_POLICY_VERSION; }

  async register(body: Record<string, unknown>, file?: Certificate, proofToken?: string) {
    // 사업자등록증·담당자 정보의 검토된 고지가 없으면 동의 사실을 저장하지 않는다.
    if (!this.signupAvailable()) throw new ServiceUnavailableException('사업자회원 필수 약관과 개인정보 고지가 준비되지 않았습니다.');
    const loginId = normalizeLoginId(body.loginId);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const businessName = typeof body.businessName === 'string' ? body.businessName.trim() : '';
    const registrationNumber = typeof body.registrationNumber === 'string' ? body.registrationNumber.replace(/-/g, '') : '';
    const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : '';
    const contactPhone = typeof body.contactPhone === 'string' ? body.contactPhone.trim() : '';
    const address = typeof body.address === 'string' && body.address.trim() ? body.address.trim() : null;
    const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;
    if (!loginId || !isValidNewPassword(body.password) || body.password !== body.confirmPassword || !displayName || displayName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) throw new BadRequestException('계정 정보를 확인해 주세요.');
    if (!businessName || businessName.length > 150 || !/^\d{10}$/.test(registrationNumber) || !contactName || contactName.length > 100 || !/^\+?[0-9 -]{8,30}$/.test(contactPhone) || contactPhone.replace(/\D/g, '').length < 8 || (address && address.length > 255) || (notes && notes.length > 10000)) throw new BadRequestException('사업자 정보를 확인해 주세요.');
    if (body.termsAccepted !== 'true' || body.privacyAccepted !== 'true' || body.businessPrivacyAccepted !== 'true') throw new BadRequestException('필수 약관과 사업자 정보 처리 고지에 동의해 주세요.');
    if (!file || file.size < 1 || file.size > 5 * 1024 * 1024) throw new BadRequestException('등록증 파일은 5MB 이하 PDF, JPG 또는 PNG여야 합니다.');
    const fileType = types.find(type => type.mime === file.mimetype && type.matches(file.buffer));
    if (!fileType) throw new BadRequestException('등록증 파일 형식이 올바르지 않습니다.');
    const proofHash = this.emailVerification.requireToken(proofToken);
    const certificateKey = `${randomBytes(24).toString('hex')}.${fileType.ext}`;
    await mkdir(privateDirectory, { recursive: true });
    await writeFile(join(privateDirectory, certificateKey), file.buffer, { flag: 'wx', mode: 0o600 });
    try {
      const token = randomBytes(32).toString('base64url');
      const account = await this.repository.register({ loginId, email, displayName, passwordHash: await hashPassword(body.password), businessName, registrationNumber, certificateKey, contactName, contactPhone, address, notes, marketing: body.marketingAccepted === 'true' }, sessionHash(token), new Date(Date.now() + ACCOUNT_SESSION_AGE_MS), proofHash);
      return { ...account, token };
    } catch (error) {
      await unlink(join(privateDirectory, certificateKey)).catch(() => undefined);
      if (error instanceof Error && error.message === 'EMAIL_NOT_VERIFIED') throw new BadRequestException('이메일 인증을 완료해 주세요.');
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') throw new ConflictException('이미 사용 중인 아이디 또는 이메일입니다.');
      throw error;
    }
  }

  mine(userIdx: number) { return this.repository.mine(userIdx); }
  list() { return this.repository.list(); }
  async detail(idx: number) { const record = await this.repository.detail(idx); if (!record) throw new NotFoundException(); const { certificateKey, userIdx, ...publicForAdmin } = record; return publicForAdmin; }

  async certificate(idx: number, ownerIdx?: number) {
    const record = await this.repository.detail(idx);
    if (!record) throw new NotFoundException();
    if (ownerIdx !== undefined && record.userIdx !== ownerIdx) throw new ForbiddenException();
    // DB가 보유한 난수 키만 사용하고 요청 경로를 파일 경로로 결합하지 않는다.
    if (!/^[a-f0-9]{48}\.(pdf|jpg|png)$/.test(record.certificateKey)) throw new NotFoundException();
    const type = record.certificateKey.endsWith('.pdf') ? 'application/pdf' : record.certificateKey.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const bytes = await readFile(join(privateDirectory, record.certificateKey)).catch(() => { throw new NotFoundException(); });
    return { bytes, type };
  }

  async review(idx: number, reviewerCode: string, body: Record<string, unknown>) {
    const decision = body.decision;
    if (decision !== 'approve' && decision !== 'reject') throw new BadRequestException('심사 결과를 선택하세요.');
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (decision === 'reject' && (!reason || reason.length > 1000)) throw new BadRequestException('반려 사유를 입력하세요.');
    const businessIdx = body.businessIdx === undefined || body.businessIdx === '' ? undefined : Number(body.businessIdx);
    const categoryIdx = body.categoryIdx === undefined || body.categoryIdx === '' ? undefined : Number(body.categoryIdx);
    if (decision === 'approve' && ((!businessIdx && !categoryIdx) || (businessIdx && categoryIdx) || (businessIdx && (!Number.isSafeInteger(businessIdx) || businessIdx < 1)) || (categoryIdx && (!Number.isSafeInteger(categoryIdx) || categoryIdx < 1)))) throw new BadRequestException('기존 업체 또는 새 업체 카테고리를 선택하세요.');
    const result = await this.repository.review(idx, reviewerCode, { decision, businessIdx, categoryIdx, reason });
    if (result === 'missing') throw new NotFoundException('신청을 찾을 수 없습니다.');
    if (result === 'reviewed') throw new ConflictException('이미 심사한 신청입니다.');
    if (result === 'reviewer_missing') throw new ForbiddenException();
    if (result === 'business_missing' || result === 'category_missing') throw new BadRequestException('연결 업체 또는 카테고리를 확인하세요.');
    return { statusCode: result };
  }
}
