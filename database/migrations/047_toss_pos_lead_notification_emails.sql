ALTER TABLE site_settings
  ADD COLUMN toss_pos_lead_notification_emails TEXT NULL COMMENT '토스 POS 상담 DB 접수 알림 이메일 목록' AFTER business_email;
