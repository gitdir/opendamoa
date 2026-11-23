CREATE TABLE franchise_brand_presentation (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '브랜드 표시 설정 식별 번호',
  brand_code VARBINARY(2048) NOT NULL COMMENT '브랜드 관리번호와 이름의 공개 식별값',
  logo_url VARCHAR(120) NULL COMMENT '관리자 등록 로고의 공개 이미지 경로',
  homepage_url VARCHAR(2048) NULL COMMENT '관리자 지정 홈페이지 주소',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '표시 설정 최초 저장 시각',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '표시 설정 최종 변경 시각',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_franchise_brand_presentation_code (brand_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin COMMENT='관리자가 설정한 가맹 브랜드 표시 정보';
