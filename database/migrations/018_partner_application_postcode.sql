ALTER TABLE partner_applications
  ADD COLUMN postcode VARCHAR(10) NULL COMMENT '신청 우편번호' AFTER address,
  ADD COLUMN address_detail VARCHAR(255) NULL COMMENT '신청 상세 주소' AFTER postcode;
