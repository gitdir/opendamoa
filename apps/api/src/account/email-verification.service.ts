import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, randomBytes, randomInt, createHash } from 'node:crypto';
import nodemailer from 'nodemailer';
import { EmailVerificationRepository, type SignupPurpose } from './email-verification.repository';
import { signupVerificationEmail } from './signup-email-template';
import { businessApprovalEmail } from './signup-email-template';

export const EMAIL_PROOF_COOKIE = 'opendamoa_signup_email_';
export const emailProofCookieName = (purpose: SignupPurpose) => `${EMAIL_PROOF_COOKIE}${purpose}`;
export const emailProofToken = (cookie: string | undefined, purpose: SignupPurpose) => cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${emailProofCookieName(purpose)}=`))?.slice(emailProofCookieName(purpose).length + 1);
export const emailProofHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const normalizedSignupEmail = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class EmailVerificationService {
  constructor(private readonly repository: EmailVerificationRepository) {}

  async sendBusinessApproval(email: string) {
    const settings = this.mailSettings();
    const content = businessApprovalEmail();
    const transport = nodemailer.createTransport({ host: settings.host, port: settings.port, secure: settings.secure, requireTLS: settings.requireTLS, tls: { rejectUnauthorized: true }, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }, connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 12000 });
    const result = await transport.sendMail({ from: { name: process.env.SMTP_FROM_NAME || '오픈다모아', address: settings.sender }, to: email, subject: content.subject, text: content.text, html: content.html });
    if (!result.accepted?.includes(email)) throw new Error('Approval email was not accepted by SMTP');
  }

  private secret() {
    const value = process.env.EMAIL_VERIFICATION_SECRET;
    if (!value || value.length < 32) throw new ServiceUnavailableException('이메일 인증 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    return value;
  }

  private mailSettings() {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT);
    const sender = process.env.SMTP_FROM_EMAIL;
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !sender || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) throw new ServiceUnavailableException('이메일 발송 서비스가 설정되지 않았습니다.');
    const secure = process.env.SMTP_SECURE === 'true';
    const gmailStartTls = host.toLowerCase() === 'smtp.gmail.com' && port === 587;
    if (gmailStartTls && (secure || process.env.SMTP_REQUIRE_TLS === 'false')) throw new ServiceUnavailableException('Gmail SMTP 587 포트의 TLS 설정을 확인해 주세요.');
    return { host, port, sender, secure, requireTLS: gmailStartTls || process.env.SMTP_REQUIRE_TLS !== 'false' };
  }

  private digest(token: string, code: string) {
    return createHmac('sha256', this.secret()).update(`${token}:${code}`).digest('hex');
  }

  async send(value: unknown, purpose: SignupPurpose, remoteAddress: string | undefined) {
    const email = normalizedSignupEmail(value);
    if (!emailPattern.test(email) || email.length > 255) throw new BadRequestException('올바른 이메일 주소를 입력해 주세요.');
    const settings = this.mailSettings();
    this.secret();
    if (await this.repository.emailExists(email)) throw new ConflictException('이미 등록된 이메일입니다.');
    const ipHash = createHmac('sha256', this.secret()).update(remoteAddress ?? 'unknown').digest('hex');
    const limits = await this.repository.sendingLimits(email, purpose, ipHash);
    if (limits.row?.sentAt && limits.row.secondsSinceSent !== null && limits.row.secondsSinceSent < 60) throw new HttpException('60초 후 인증코드를 다시 발송해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    const withinHour = limits.row && limits.row.secondsSinceWindow < 3600;
    if ((withinHour && limits.row!.sendCount >= 5) || limits.ipCount >= 20) throw new HttpException('인증 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    const token = randomBytes(32).toString('base64url');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const tokenHash = emailProofHash(token);
    await this.repository.replace(email, purpose, tokenHash, this.digest(token, code), ipHash, withinHour ? limits.row!.sendCount + 1 : 1, withinHour ? new Date(limits.row!.windowStartedAt) : new Date());
    try {
      // Gmail 587 포트는 STARTTLS를 필수로 사용하고 인증서 검증을 유지한다.
      const transport = nodemailer.createTransport({ host: settings.host, port: settings.port, secure: settings.secure, requireTLS: settings.requireTLS, tls: { rejectUnauthorized: true }, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }, connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 12000 });
      const content = signupVerificationEmail(code);
      await transport.sendMail({ from: { name: process.env.SMTP_FROM_NAME || '오픈다모아', address: settings.sender }, to: email, subject: content.subject, text: content.text, html: content.html });
      await this.repository.sent(tokenHash);
      return { token, expiresInSeconds: 300, resendAfterSeconds: 60 };
    } catch {
      await this.repository.failed(tokenHash);
      throw new ServiceUnavailableException('인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  async verify(token: string | undefined, code: unknown) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new BadRequestException('인증코드를 다시 발송해 주세요.');
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new BadRequestException('인증코드 6자리를 입력해 주세요.');
    const result = await this.repository.verify(emailProofHash(token), this.digest(token, code));
    if (result === 'expired') throw new BadRequestException('인증코드가 만료되었습니다. 다시 발송해 주세요.');
    if (result === 'limited') throw new HttpException('인증 시도 횟수를 초과했습니다. 코드를 다시 발송해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    if (result === 'invalid') throw new BadRequestException('인증코드가 일치하지 않습니다.');
    return { verified: true };
  }

  requireToken(token: string | undefined) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new BadRequestException('이메일 인증을 완료해 주세요.');
    return emailProofHash(token);
  }
}
