import { Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { SiteSettingsRepository } from '../admin/settings/site-settings.repository';
import { tossPosNotificationHtml, type TossPosEmailLead } from './toss-pos-notification-template';

@Injectable()
export class TossPosNotificationService {
  private readonly logger = new Logger(TossPosNotificationService.name);
  constructor(private readonly settings: SiteSettingsRepository) {}

  async notifyNewLead(lead: TossPosEmailLead): Promise<void> {
    try {
      const recipients = await this.settings.tossPosLeadNotificationRecipients();
      if (!recipients.length) return;
      const host = process.env.SMTP_HOST;
      const port = Number(process.env.SMTP_PORT);
      const sender = process.env.SMTP_FROM_EMAIL;
      if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !sender || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
        this.logger.warn('토스 POS 상담 알림 메일 설정이 없어 발송하지 못했습니다.');
        return;
      }
      const secure = process.env.SMTP_SECURE === 'true';
      const gmailStartTls = host.toLowerCase() === 'smtp.gmail.com' && port === 587;
      if (gmailStartTls && (secure || process.env.SMTP_REQUIRE_TLS === 'false')) {
        this.logger.warn('토스 POS 상담 알림 메일 TLS 설정을 확인해 주세요.');
        return;
      }
      const transport = nodemailer.createTransport({ host, port, secure, requireTLS: gmailStartTls || process.env.SMTP_REQUIRE_TLS !== 'false', tls: { rejectUnauthorized: true }, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }, connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 12000 });
      const adminUrl = new URL('/odadmin/toss-pos', process.env.PUBLIC_SITE_URL || process.env.WEB_ORIGIN || 'http://localhost:81').toString();
      const result = await transport.sendMail({
        from: { name: process.env.SMTP_FROM_NAME || '오픈다모아', address: sender },
        to: sender,
        bcc: recipients,
        subject: '[오픈다모아] 토스 POS 상담 DB 신규 접수',
        text: `새로운 토스 POS 상담 신청이 접수되었습니다.\n관리자 화면에서 확인해 주세요.\n${adminUrl}`,
        html: tossPosNotificationHtml(lead, adminUrl),
      });
      if (recipients.some(email => !result.accepted?.includes(email))) this.logger.warn('일부 토스 POS 상담 알림 이메일이 SMTP 서버에서 수락되지 않았습니다.');
    } catch {
      // 알림 전송 실패는 저장된 상담 신청을 취소하지 않습니다. 개인정보나 메일 주소는 로그에 남기지 않습니다.
      this.logger.warn('토스 POS 상담 알림 이메일을 보내지 못했습니다.');
    }
  }
}
