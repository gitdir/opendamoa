import { BadRequestException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';
import { hashPassword, isValidNewPassword } from '../admin/auth/password';
import { RecoveryRepository, type RecoveryPurpose } from './recovery.repository';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const generic = { message: '입력한 정보에 해당하는 계정이 있으면 안내 메일을 발송합니다.' };
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]!);

@Injectable()
export class RecoveryService {
  constructor(private readonly repository: RecoveryRepository) {}

  private secret() {
    const value = process.env.EMAIL_VERIFICATION_SECRET;
    if (!value || value.length < 32) throw new ServiceUnavailableException('계정 복구 서비스를 사용할 수 없습니다.');
    return value;
  }
  private address(value: unknown) {
    const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!emailPattern.test(email) || email.length > 255) throw new BadRequestException('올바른 이메일 주소를 입력해 주세요.');
    return email;
  }
  private async mail(to: string, subject: string, text: string, html: string) {
    const host = process.env.SMTP_HOST, port = Number(process.env.SMTP_PORT), from = process.env.SMTP_FROM_EMAIL;
    if (!host || !Number.isInteger(port) || !from || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) throw new ServiceUnavailableException('이메일 발송 서비스가 설정되지 않았습니다.');
    const transport = nodemailer.createTransport({ host, port, secure: process.env.SMTP_SECURE === 'true', requireTLS: process.env.SMTP_REQUIRE_TLS !== 'false', tls: { rejectUnauthorized:true }, auth: { user:process.env.SMTP_USER, pass:process.env.SMTP_PASSWORD }, connectionTimeout:12000, greetingTimeout:12000, socketTimeout:12000 });
    const result = await transport.sendMail({ from:{ name:process.env.SMTP_FROM_NAME || '오픈다모아', address:from }, to, subject, text, html });
    if (!result.accepted?.includes(to)) throw new Error('Recovery mail was not accepted');
  }
  private async prepare(email: string, purpose: RecoveryPurpose, ip: string | undefined) {
    const ipHash = createHmac('sha256', this.secret()).update(ip ?? 'unknown').digest('hex');
    if (await this.repository.limited(email, purpose, ipHash)) throw new HttpException('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    return ipHash;
  }
  async requestId(value: unknown, ip: string | undefined) {
    const email = this.address(value), ipHash = await this.prepare(email, 'login_id', ip);
    const user = await this.repository.findMember(email);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const hash = createHmac('sha256', this.secret()).update(`login_id:${email}:${code}`).digest('hex');
    await this.repository.replace(email, 'login_id', user?.idx ?? null, hash, ipHash, 5);
    try {
      await this.mail(email, '[오픈다모아] 아이디 찾기 인증번호', `아이디 찾기 인증번호: ${code}\n5분 이내에 입력해 주세요. 요청하지 않으셨다면 무시해 주세요.`, `<table role="presentation" style="font-family:Arial,sans-serif;max-width:520px;width:100%;border:1px solid #dbe3ef"><tr><td style="background:#122345;color:#fff;padding:24px;font-weight:bold">OPENDAMOA · 아이디 찾기</td></tr><tr><td style="padding:28px;color:#122345">인증번호: <strong style="color:#ed174c;font-size:28px">${code}</strong><p>5분 이내에 입력해 주세요.</p></td></tr></table>`);
      await this.repository.sent(hash);
    } catch { await this.repository.failed(hash); throw new ServiceUnavailableException('인증 메일을 보내지 못했습니다.'); }
    return generic;
  }
  async verifyId(value: unknown, code: unknown) {
    const email = this.address(value);
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new BadRequestException('인증번호 6자리를 입력해 주세요.');
    const hash = createHmac('sha256', this.secret()).update(`login_id:${email}:${code}`).digest('hex');
    const loginId = await this.repository.verifyId(email, hash);
    if (!loginId) throw new BadRequestException('인증번호가 올바르지 않거나 만료되었습니다.');
    return { loginId: loginId.length <= 3 ? `${loginId[0]}**` : `${loginId.slice(0,2)}${'*'.repeat(Math.min(6, loginId.length-3))}${loginId.slice(-1)}` };
  }
  async requestPassword(login: unknown, value: unknown, ip: string | undefined) {
    const email = this.address(value);
    const loginId = typeof login === 'string' && /^[a-z][a-z0-9_]{3,39}$/.test(login.trim()) ? login.trim() : '';
    const ipHash = await this.prepare(email, 'password', ip);
    const user = loginId ? await this.repository.findMember(email, loginId) : null;
    const token = randomBytes(32).toString('base64url'), hash = digest(token);
    await this.repository.replace(email, 'password', user?.idx ?? null, hash, ipHash, 30);
    if (user) {
      const origin = new URL(process.env.PUBLIC_SITE_URL || process.env.WEB_ORIGIN || 'http://localhost:81');
      if (!['http:', 'https:'].includes(origin.protocol) || (process.env.NODE_ENV === 'production' && origin.protocol !== 'https:') || origin.username || origin.password) throw new ServiceUnavailableException('사이트 주소 설정을 확인해 주세요.');
      const url = new URL('/account-recovery/reset', origin.origin); url.hash = token;
      const link = url.href;
      try { await this.mail(email, '[오픈다모아] 비밀번호 재설정', `비밀번호 재설정 링크(30분 유효): ${link}\n요청하지 않으셨다면 무시해 주세요.`, `<table role="presentation" style="font-family:Arial,sans-serif;max-width:520px;width:100%;border:1px solid #dbe3ef"><tr><td style="background:#122345;color:#fff;padding:24px;font-weight:bold">OPENDAMOA · 비밀번호 재설정</td></tr><tr><td style="padding:28px;color:#122345"><p>아래 링크는 30분 동안 한 번만 사용할 수 있습니다.</p><a href="${escapeHtml(link)}" style="display:inline-block;background:#ed174c;color:#fff;padding:14px 20px;text-decoration:none">비밀번호 재설정</a></td></tr></table>`); await this.repository.sent(hash); }
      catch { await this.repository.failed(hash); }
    }
    return generic;
  }
  async validToken(token: unknown) { return { valid: typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) && await this.repository.validReset(digest(token)) }; }
  async reset(token: unknown, password: unknown, confirmation: unknown) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new BadRequestException('재설정 링크가 유효하지 않습니다.');
    if (!isValidNewPassword(password) || password !== confirmation) throw new BadRequestException('비밀번호는 8–20자로 입력하고 확인값을 일치시켜 주세요.');
    if (!await this.repository.consumeReset(digest(token), await hashPassword(password))) throw new BadRequestException('재설정 링크가 만료되었거나 이미 사용되었습니다.');
    return { reset: true };
  }
}
