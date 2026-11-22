CREATE TABLE franchise_brand_allotments (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '브랜드 부담금 자료 식별 번호',
  reporting_year CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '원본 가맹사업 기준연도',
  brand_mnno VARCHAR(64) COLLATE utf8mb4_0900_bin NOT NULL COMMENT '원본 브랜드 관리번호',
  jnghdqrtrs_mnno TEXT NULL COMMENT '원본 가맹본부 관리번호',
  brand_nm TEXT NULL COMMENT '브랜드명',
  induty_lclas_nm TEXT NULL COMMENT '업종 대분류명',
  induty_mlsfc_nm TEXT NULL COMMENT '업종 중분류명',
  jng_amt_scope_val TEXT NULL COMMENT '가입 가맹금 범위 원문',
  edu_amt_scope_val TEXT NULL COMMENT '교육금 범위 원문',
  assrnc_amt_scope_val TEXT NULL COMMENT '보증금 범위 원문',
  etc_amt_scope_val TEXT NULL COMMENT '기타 부담금 범위 원문',
  smtn_amt_scope_val TEXT NULL COMMENT '부담금 합계 범위 원문',
  crrncy_unit_cd_nm TEXT NULL COMMENT '천원 등 원본 통화 단위 표기',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '최초 저장 시각',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '마지막 원본 변경 저장 시각',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_franchise_brand_allotments_identity (reporting_year, brand_mnno)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='브랜드 가맹점 사업자 부담금 공개 범위';

ALTER TABLE franchise_refresh_jobs
  MODIFY COLUMN dataset ENUM('headquarters', 'operating-costs', 'brand-allotments') NOT NULL
    COMMENT '식별번호 조회 수집기';
