-- 브랜드 식별 규칙은 로컬 원본 충돌을 해결할 때까지 057의 연도별 이력과 기존 키를 유지한다.
ALTER TABLE franchise_brands
  ADD COLUMN is_visible TINYINT(1) NOT NULL DEFAULT 1 COMMENT '공개 표시 여부 1 공개 0 숨김',
  ADD CONSTRAINT chk_franchise_brands_visibility CHECK (is_visible IN (0, 1));

ALTER TABLE franchise_headquarters
  MODIFY jnghdqrtrs_mnno VARCHAR(64) COLLATE utf8mb4_0900_bin NOT NULL COMMENT '가맹본부 관리번호',
  ADD UNIQUE KEY uq_franchise_headquarters_identity (reporting_year, jnghdqrtrs_mnno),
  DROP INDEX uq_franchise_headquarters_source,
  DROP COLUMN source_key,
  DROP COLUMN content_hash;

-- NULL과 빈 문자열은 서로 다른 원본 값이므로 인덱스에서도 구분한다.
ALTER TABLE franchise_startup_costs
  MODIFY brand_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '브랜드명',
  ADD COLUMN brand_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(brand_nm IS NULL, 0x00, CONCAT(0x01, CAST(brand_nm AS BINARY)))) STORED NOT NULL COMMENT '브랜드명 원본 식별 바이트',
  MODIFY corp_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '법인명',
  ADD COLUMN corp_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(corp_nm IS NULL, 0x00, CONCAT(0x01, CAST(corp_nm AS BINARY)))) STORED NOT NULL COMMENT '법인명 원본 식별 바이트',
  MODIFY induty_lclas_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '업종 대분류명',
  ADD COLUMN induty_lclas_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(induty_lclas_nm IS NULL, 0x00, CONCAT(0x01, CAST(induty_lclas_nm AS BINARY)))) STORED NOT NULL COMMENT '업종 대분류명 원본 식별 바이트',
  MODIFY induty_mlsfc_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '업종 중분류명',
  ADD COLUMN induty_mlsfc_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(induty_mlsfc_nm IS NULL, 0x00, CONCAT(0x01, CAST(induty_mlsfc_nm AS BINARY)))) STORED NOT NULL COMMENT '업종 중분류명 원본 식별 바이트',
  ADD UNIQUE KEY uq_franchise_startup_costs_identity (reporting_year, brand_nm_identity, corp_nm_identity, induty_lclas_nm_identity, induty_mlsfc_nm_identity),
  DROP INDEX uq_franchise_startup_costs_source,
  DROP COLUMN source_key,
  DROP COLUMN content_hash;

-- NULL과 빈 문자열은 서로 다른 원본 값이므로 인덱스에서도 구분한다.
ALTER TABLE franchise_store_stats
  MODIFY brand_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '브랜드명',
  ADD COLUMN brand_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(brand_nm IS NULL, 0x00, CONCAT(0x01, CAST(brand_nm AS BINARY)))) STORED NOT NULL COMMENT '브랜드명 원본 식별 바이트',
  MODIFY corp_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '법인명',
  ADD COLUMN corp_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(corp_nm IS NULL, 0x00, CONCAT(0x01, CAST(corp_nm AS BINARY)))) STORED NOT NULL COMMENT '법인명 원본 식별 바이트',
  MODIFY induty_lclas_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '업종 대분류명',
  ADD COLUMN induty_lclas_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(induty_lclas_nm IS NULL, 0x00, CONCAT(0x01, CAST(induty_lclas_nm AS BINARY)))) STORED NOT NULL COMMENT '업종 대분류명 원본 식별 바이트',
  MODIFY induty_mlsfc_nm VARCHAR(191) COLLATE utf8mb4_0900_bin NULL COMMENT '업종 중분류명',
  ADD COLUMN induty_mlsfc_nm_identity VARBINARY(765) GENERATED ALWAYS AS
    (IF(induty_mlsfc_nm IS NULL, 0x00, CONCAT(0x01, CAST(induty_mlsfc_nm AS BINARY)))) STORED NOT NULL COMMENT '업종 중분류명 원본 식별 바이트',
  ADD UNIQUE KEY uq_franchise_store_stats_identity (reporting_year, brand_nm_identity, corp_nm_identity, induty_lclas_nm_identity, induty_mlsfc_nm_identity),
  DROP INDEX uq_franchise_store_stats_source,
  DROP COLUMN source_key,
  DROP COLUMN content_hash;

ALTER TABLE franchise_operating_costs
  MODIFY brand_mnno VARCHAR(64) COLLATE utf8mb4_0900_bin NOT NULL COMMENT '브랜드 관리번호',
  MODIFY bnd_ct_sn BIGINT NOT NULL COMMENT '부담비용 원본 일련번호',
  ADD UNIQUE KEY uq_franchise_operating_costs_identity (reporting_year, brand_mnno, bnd_ct_sn),
  DROP INDEX uq_franchise_operating_costs_source,
  DROP COLUMN source_key,
  DROP COLUMN content_hash;

ALTER TABLE franchise_sync_logs
  ADD COLUMN schedule_date DATE NULL COMMENT '일일 수집의 한국 기준 실행일',
  ADD UNIQUE KEY uq_franchise_sync_schedule (dataset, schedule_date);

CREATE TABLE franchise_refresh_jobs (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '갱신 작업 식별 번호',
  dataset ENUM('headquarters', 'operating-costs') NOT NULL COMMENT '식별번호 조회 수집기',
  source_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '원본 관리번호',
  reporting_year CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '요청 기준연도',
  requested_at DATETIME(6) NULL COMMENT '보류 중인 갱신 요청 시각 UTC',
  last_fetched_at DATETIME(6) NULL COMMENT '마지막 정상 원본 확인 시각 UTC',
  retry_after_at DATETIME(6) NULL COMMENT '실패 후 재요청 허용 시각 UTC',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_franchise_refresh_target (dataset, source_id, reporting_year),
  KEY ix_franchise_refresh_pending (requested_at, idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='가맹 상세 갱신 대기 및 원본 확인 기록';

-- 이미 검증된 수동 실행의 관리번호별 최근 시각을 이관해 불필요한 재조회 방지
INSERT INTO franchise_refresh_jobs (dataset, source_id, reporting_year, last_fetched_at)
SELECT l.dataset, CONVERT(j.source_id USING ascii) COLLATE ascii_bin, l.reporting_year, MAX(l.finished_at)
FROM franchise_sync_logs AS l
JOIN JSON_TABLE(l.requested_ids, '$[*]' COLUMNS (source_id VARCHAR(64) PATH '$')) AS j
WHERE l.dataset IN ('headquarters', 'operating-costs') AND l.status IN ('success', 'empty')
  AND l.finished_at IS NOT NULL
GROUP BY l.dataset, CONVERT(j.source_id USING ascii) COLLATE ascii_bin, l.reporting_year;
