ALTER TABLE business_applications
  ADD COLUMN email VARCHAR(255) NULL COMMENT '신청 업체 이메일' AFTER phone;
