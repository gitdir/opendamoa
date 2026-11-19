import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { normalizeLoginId } from '../admin/auth/login-id';
import { hashPassword, isValidNewPassword } from '../admin/auth/password';
import { BusinessMembershipRepository, type ApplicationEdit } from './business-membership.repository';
import { EmailVerificationService } from '../account/email-verification.service';
import { signupPolicyStatus } from '../account/signup-policy';
import { consentVersions } from '../account/legal-consent';

type Certificate = { buffer: Buffer; originalname: string; mimetype: string; size: number };
function certificateDirectory() {
  const configured = process.env.BUSINESS_CERTIFICATE_STORAGE_ROOT;
  if (configured) {
    if (!isAbsolute(configured)) throw new ServiceUnavailableException('사업자등록증 저장소 경로를 확인해 주세요.');
    return resolve(configured);
  }
  if (process.env.NODE_ENV === 'production') throw new ServiceUnavailableException('사업자등록증 저장소를 설정해 주세요.');
  return join(__dirname, '../../private/certificates');
}
const types = [
  { mime: 'application/pdf', ext: 'pdf', matches: (b: Buffer) => b.subarray(0, 5).toString() === '%PDF-' },
  { mime: 'image/jpeg', ext: 'jpg', matches: (b: Buffer) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', matches: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
] as const;

@Injectable()
export class BusinessMembershipService {
  private readonly logger = new Logger(BusinessMembershipService.name);
  constructor(private readonly repository: BusinessMembershipRepository, private readonly emailVerification: EmailVerificationService) {}

  async signupStatus() { const status = signupPolicyStatus('business'); return { ...status, available: status.available && await this.repository.hasPublishedRequiredDocuments() }; }
  async signupAvailable() { return (await this.signupStatus()).available; }

  async register(body: Record<string, unknown>, file?: Certificate, proofToken?: string) {
    // 사업자등록증·담당자 정보의 검토된 고지가 없으면 동의 사실을 저장하지 않는다.
    if (!(await this.signupAvailable())) throw new ServiceUnavailableException('사업자회원 필수 약관과 개인정보 고지가 준비되지 않았습니다.');
    const loginId = normalizeLoginId(body.loginId);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const businessName = typeof body.businessName === 'string' ? body.businessName.trim() : '';
    const registrationNumber = typeof body.registrationNumber === 'string' ? body.registrationNumber.replace(/-/g, '') : '';
    const contactName = typeof body.contactName === 'string' ? body.contactName.trim() : '';
    const contactPhone = typeof body.contactPhone === 'string' ? body.contactPhone.trim() : '';
    const address = typeof body.address === 'string' && body.address.trim() ? body.address.trim() : null;
    const postcode = typeof body.postcode === 'string' && body.postcode.trim() ? body.postcode.trim() : null;
    const addressDetail = typeof body.addressDetail === 'string' && body.addressDetail.trim() ? body.addressDetail.trim() : null;
    const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;
    if (!loginId || !isValidNewPassword(body.password) || body.password !== body.confirmPassword || !displayName || displayName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) throw new BadRequestException('계정 정보를 확인해 주세요.');
    if (!businessName || businessName.length > 150 || !/^\d{10}$/.test(registrationNumber) || !contactName || contactName.length > 100 || !/^\+?[0-9 -]{8,30}$/.test(contactPhone) || contactPhone.replace(/\D/g, '').length < 8 || (address && address.length > 255) || (postcode && !/^\d{5}$/.test(postcode)) || (addressDetail && addressDetail.length > 255) || (notes && notes.length > 10000)) throw new BadRequestException('사업자 정보를 확인해 주세요.');
    if (body.termsAccepted !== 'true' || body.privacyAccepted !== 'true' || body.businessPrivacyAccepted !== 'true') throw new BadRequestException('필수 약관과 사업자 정보 처리 고지에 동의해 주세요.');
    if (!file || file.size < 1 || file.size > 5 * 1024 * 1024) throw new BadRequestException('등록증 파일은 5MB 이하 PDF, JPG 또는 PNG여야 합니다.');
    const fileType = types.find(type => type.mime === file.mimetype && type.matches(file.buffer));
    if (!fileType) throw new BadRequestException('등록증 파일 형식이 올바르지 않습니다.');
    const proofHash = this.emailVerification.requireToken(proofToken);
    const certificateKey = `${randomBytes(24).toString('hex')}.${fileType.ext}`;
    await mkdir(certificateDirectory(), { recursive: true });
    await writeFile(join(certificateDirectory(), certificateKey), file.buffer, { flag: 'wx', mode: 0o600 });
    try {
      return await this.repository.register({ loginId, email, displayName, passwordHash: await hashPassword(body.password), businessName, registrationNumber, certificateKey, contactName, contactPhone, address, postcode, addressDetail, notes, marketing: body.marketingAccepted === 'true', versions: consentVersions(body.consentVersions) }, proofHash);
    } catch (error) {
      await unlink(join(certificateDirectory(), certificateKey)).catch(() => undefined);
      if (error instanceof Error && error.message === 'EMAIL_NOT_VERIFIED') throw new BadRequestException('이메일 인증을 완료해 주세요.');
      if (error instanceof Error && error.message === 'REQUIRED_LEGAL_DOCUMENTS_UNPUBLISHED') throw new ServiceUnavailableException('필수 약관 문서가 게시되지 않았습니다.');
      if (error instanceof Error && error.message === 'LEGAL_DOCUMENTS_CHANGED') throw new BadRequestException('약관이 변경되었습니다. 새 문서를 확인하고 다시 동의해 주세요.');
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') throw new ConflictException('이미 사용 중인 아이디 또는 이메일입니다.');
      throw error;
    }
  }

  mine(userIdx: number) { return this.repository.mine(userIdx); }
  list(query: Record<string, unknown> = {}) {
    const page = Number(query.page ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new BadRequestException('페이지 번호를 확인해 주세요.');
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    const status = typeof query.status === 'string' ? query.status : '';
    const sort = query.sort === 'oldest' ? 'oldest' : 'newest';
    if (q.length > 100 || !['', 'pending', 'approved', 'rejected'].includes(status)) throw new BadRequestException('검색 조건을 확인해 주세요.');
    return this.repository.list({ q, status, sort, page, size: 20 });
  }
  async detail(idx: number) { const record = await this.repository.detail(idx); if (!record) throw new NotFoundException(); const { certificateKey, userIdx, ...publicForAdmin } = record; return { ...publicForAdmin, assignedBusinesses: await this.repository.assignedBusinesses(userIdx) }; }

  async update(idx: number, reviewerCode: string, body: Record<string, unknown>, file?: Certificate) {
    const businessIdx = body.businessIdx === undefined || body.businessIdx === '' ? undefined : Number(body.businessIdx);
    if (businessIdx !== undefined && (!Number.isSafeInteger(businessIdx) || businessIdx < 1)) throw new BadRequestException('연결 업체를 확인해 주세요.');
    const removeCertificate = body.removeCertificate === 'true';
    if (body.removeCertificate !== undefined && body.removeCertificate !== 'true' && body.removeCertificate !== 'false') throw new BadRequestException('등록증 삭제 요청을 확인해 주세요.');
    if (removeCertificate && file) throw new BadRequestException('등록증 삭제와 교체를 동시에 요청할 수 없습니다.');
    const required = (key: string) => typeof body[key] === 'string' ? (body[key] as string).trim() : '';
    const loginId = normalizeLoginId(body.loginId);
    const input: ApplicationEdit = {
      displayName: required('displayName'), loginId: loginId ?? '', email: required('email').toLowerCase(),
      businessName: required('businessName'), registrationNumber: required('registrationNumber').replace(/-/g, ''),
      contactName: required('contactName'), contactPhone: required('contactPhone'),
      address: required('address') || null, postcode: required('postcode') || null,
      addressDetail: required('addressDetail') || null, notes: required('notes') || null,
    };
    if (!loginId) throw new BadRequestException('로그인 아이디는 영문 소문자로 시작하는 4~40자 영문·숫자·밑줄이어야 합니다.');
    if (!input.displayName || input.displayName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || input.email.length > 255) throw new BadRequestException('닉네임 또는 이메일을 확인해 주세요.');
    if (!input.businessName || input.businessName.length > 150 || !/^\d{10}$/.test(input.registrationNumber) || !input.contactName || input.contactName.length > 100 || !/^\+?[0-9 -]{8,30}$/.test(input.contactPhone) || input.contactPhone.replace(/\D/g, '').length < 8 || (input.address && input.address.length > 255) || (input.postcode && !/^\d{5}$/.test(input.postcode)) || (input.addressDetail && input.addressDetail.length > 255) || (input.notes && input.notes.length > 10000)) throw new BadRequestException('사업자 신청 정보를 확인해 주세요.');
    let certificateKey: string | undefined;
    if (file) {
      if (file.size < 1 || file.size > 5 * 1024 * 1024) throw new BadRequestException('등록증 파일은 5MB 이하 PDF, JPG 또는 PNG여야 합니다.');
      const fileType = types.find(type => type.mime === file.mimetype && type.matches(file.buffer));
      if (!fileType) throw new BadRequestException('등록증 파일 형식이 올바르지 않습니다.');
      certificateKey = `${randomBytes(24).toString('hex')}.${fileType.ext}`;
      await mkdir(certificateDirectory(), { recursive: true });
      await writeFile(join(certificateDirectory(), certificateKey), file.buffer, { flag: 'wx', mode: 0o600 });
    }
    let result: Awaited<ReturnType<BusinessMembershipRepository['update']>>;
    try {
      result = await this.repository.update(idx, input, reviewerCode, certificateKey, removeCertificate, businessIdx);
      if (!result) throw new NotFoundException('신청을 찾을 수 없습니다.');
      if (result === 'duplicate') throw new ConflictException('이미 사용 중인 아이디 또는 이메일입니다.');
      if (result === 'business_missing') throw new BadRequestException('연결할 업체를 확인해 주세요.');
      if (result === 'manager_limit') throw new ConflictException('이 업체에는 사업자회원 관리 계정을 최대 3개까지 연결할 수 있습니다.');
    } catch (error) {
      if (certificateKey) await unlink(join(certificateDirectory(), certificateKey)).catch(() => undefined);
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') throw new ConflictException('이미 사용 중인 아이디 또는 이메일입니다.');
      throw error;
    }
    if (result.previousCertificateKey && (removeCertificate || certificateKey) && /^[a-f0-9]{48}\.(pdf|jpg|png)$/.test(result.previousCertificateKey)) {
      // DB 변경이 확정된 뒤 참조가 끊긴 비공개 파일만 정리한다.
      if (await this.repository.certificateReferenceCount(result.previousCertificateKey).catch(() => 1) === 0) {
        await unlink(join(certificateDirectory(), result.previousCertificateKey)).catch(() => undefined);
      }
    }
    return this.detail(idx);
  }

  async certificate(idx: number, ownerIdx?: number) {
    const record = await this.repository.detail(idx);
    if (!record) throw new NotFoundException();
    if (ownerIdx !== undefined && record.userIdx !== ownerIdx) throw new ForbiddenException();
    // DB가 보유한 난수 키만 사용하고 요청 경로를 파일 경로로 결합하지 않는다.
    if (!record.certificateKey || !/^[a-f0-9]{48}\.(pdf|jpg|png)$/.test(record.certificateKey)) throw new NotFoundException();
    const type = record.certificateKey.endsWith('.pdf') ? 'application/pdf' : record.certificateKey.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const bytes = await readFile(join(certificateDirectory(), record.certificateKey)).catch(() => { throw new NotFoundException(); });
    return { bytes, type };
  }

  async review(idx: number, reviewerCode: string, body: Record<string, unknown>) {
    const decision = body.decision;
    if (decision !== 'approve' && decision !== 'reject') throw new BadRequestException('심사 결과를 선택하세요.');
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (decision === 'reject' && (!reason || reason.length > 1000)) throw new BadRequestException('반려 사유를 입력하세요.');
    const result = await this.repository.review(idx, reviewerCode, { decision, reason });
    if (result === 'missing') throw new NotFoundException('신청을 찾을 수 없습니다.');
    if (result === 'reviewed') throw new ConflictException('이미 심사한 신청입니다.');
    if (result === 'certificate_missing') throw new BadRequestException('사업자등록증을 등록한 뒤 승인해 주세요.');
    if (result === 'reviewer_missing') throw new ForbiddenException();
    if (typeof result === 'object') {
      try {
        await this.emailVerification.sendBusinessApproval(result.email);
        return { statusCode: 'approved', emailNotification: 'sent' };
      } catch {
        this.logger.error(`Business approval email delivery failed for application ${idx}`);
        return { statusCode: 'approved', emailNotification: 'failed', message: '승인은 완료되었지만 알림 이메일을 보내지 못했습니다. 메일 설정을 확인해 주세요.' };
      }
    }
    return { statusCode: result };
  }
}
