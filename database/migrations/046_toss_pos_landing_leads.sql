ALTER TABLE toss_pos_leads
  MODIFY COLUMN business_name VARCHAR(150) NULL COMMENT '상호명',
  MODIFY COLUMN opening_region VARCHAR(150) NULL COMMENT '예정 매장 오픈지역',
  ADD COLUMN business_registration_number CHAR(10) NULL COMMENT '사업자등록번호' AFTER toss_pos_usage,
  ADD COLUMN industry VARCHAR(50) NULL COMMENT '상담 업종' AFTER business_registration_number,
  ADD COLUMN store_stage VARCHAR(40) NULL COMMENT '매장 운영 상황 원문' AFTER industry,
  ADD COLUMN submitted_ip VARCHAR(45) NULL COMMENT '상담 접수 IP 주소' AFTER inquiry_content,
  ADD COLUMN partner_share_consent_at DATETIME(6) NULL COMMENT '제3자 제공 동의 일시 UTC' AFTER privacy_consent_at,
  ADD COLUMN duplicate_28d TINYINT(1) NOT NULL DEFAULT 0 COMMENT '접수 전 28일 중복 여부' AFTER partner_share_consent_at,
  ADD KEY ix_toss_pos_leads_business_number_created (business_registration_number, created_at),
  DROP CHECK chk_toss_pos_leads_usage,
  ADD CONSTRAINT chk_toss_pos_leads_usage CHECK (toss_pos_usage IN ('experienced','inexperienced','unknown'));
