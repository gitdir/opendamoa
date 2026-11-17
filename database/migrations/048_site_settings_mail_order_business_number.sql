ALTER TABLE site_settings
  ADD COLUMN mail_order_business_number VARCHAR(100) NULL COMMENT '푸터 통신판매업 신고번호' AFTER business_registration_number;
