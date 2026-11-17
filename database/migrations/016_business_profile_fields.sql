ALTER TABLE businesses
  ADD COLUMN contact_mobile VARCHAR(30) NULL COMMENT '담당자 휴대전화' AFTER phone,
  ADD COLUMN service_regions JSON NULL COMMENT '시공 가능 지역 목록' AFTER description,
  ADD COLUMN keywords JSON NULL COMMENT '업체 검색어 목록' AFTER service_regions,
  ADD COLUMN sns_links JSON NULL COMMENT '업체 온라인 채널 주소 목록' AFTER keywords;

ALTER TABLE business_applications
  ADD COLUMN contact_mobile VARCHAR(30) NULL COMMENT '신청 담당자 휴대전화' AFTER phone,
  ADD COLUMN postcode VARCHAR(10) NULL COMMENT '신청 우편번호' AFTER address,
  ADD COLUMN address_detail VARCHAR(255) NULL COMMENT '신청 상세 주소' AFTER postcode,
  ADD COLUMN latitude DECIMAL(10,7) NULL COMMENT '신청 위도 좌표' AFTER address_detail,
  ADD COLUMN longitude DECIMAL(10,7) NULL COMMENT '신청 경도 좌표' AFTER latitude,
  ADD COLUMN services JSON NULL COMMENT '신청 제작 종류 목록' AFTER longitude,
  ADD COLUMN service_regions JSON NULL COMMENT '신청 시공 가능 지역 목록' AFTER services,
  ADD COLUMN keywords JSON NULL COMMENT '신청 검색어 목록' AFTER service_regions,
  ADD COLUMN sns_links JSON NULL COMMENT '신청 온라인 채널 주소 목록' AFTER keywords,
  ADD COLUMN representative_image_url VARCHAR(500) NULL COMMENT '신청 대표 이미지 주소' AFTER sns_links;
