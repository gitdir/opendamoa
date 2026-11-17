ALTER TABLE site_settings
  ADD COLUMN business_company_name VARCHAR(150) NULL COMMENT '푸터 사업자 상호',
  ADD COLUMN business_representative_name VARCHAR(100) NULL COMMENT '푸터 대표자 이름',
  ADD COLUMN business_registration_number VARCHAR(30) NULL COMMENT '푸터 사업자등록번호',
  ADD COLUMN business_address VARCHAR(500) NULL COMMENT '푸터 사업자 주소',
  ADD COLUMN business_contact VARCHAR(100) NULL COMMENT '푸터 사업자 연락처',
  ADD COLUMN business_email VARCHAR(255) NULL COMMENT '푸터 사업자 이메일';
