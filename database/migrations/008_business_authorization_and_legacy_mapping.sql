ALTER TABLE businesses
  ADD COLUMN operational_status VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT '업체 운영 상태 코드' AFTER publication_status,
  ADD KEY ix_businesses_operational_publication (operational_status, publication_status, approval_status);

CREATE TABLE account_sessions (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '일반 계정 세션 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '로그인 사용자 식별 번호',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '세션 토큰 해시',
  expires_at DATETIME(6) NOT NULL COMMENT '세션 만료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '세션 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_account_sessions_token (token_hash), KEY ix_account_sessions_user (user_idx, expires_at),
  CONSTRAINT fk_account_sessions_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='일반 사용자 로그인 세션';

CREATE TABLE business_applications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 등록 신청 식별 번호',
  applicant_user_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 사용자 식별 번호',
  category_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 업체 카테고리 식별 번호',
  business_idx BIGINT UNSIGNED NULL COMMENT '승인 후 생성 업체 식별 번호',
  business_name VARCHAR(150) NOT NULL COMMENT '신청 업체 이름',
  description TEXT NULL COMMENT '신청 업체 소개',
  phone VARCHAR(30) NULL COMMENT '신청 업체 연락처',
  address VARCHAR(255) NULL COMMENT '신청 업체 주소',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '신청 심사 상태 코드',
  reviewed_by_user_idx BIGINT UNSIGNED NULL COMMENT '심사 관리자 식별 번호',
  reviewed_at DATETIME(6) NULL COMMENT '신청 심사 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '신청 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_applications_business (business_idx),
  KEY ix_business_applications_status (status_code, created_at), KEY ix_business_applications_applicant (applicant_user_idx, created_at),
  CONSTRAINT fk_business_applications_applicant FOREIGN KEY (applicant_user_idx) REFERENCES users (idx),
  CONSTRAINT fk_business_applications_category FOREIGN KEY (category_idx) REFERENCES categories (idx),
  CONSTRAINT fk_business_applications_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_business_applications_reviewer FOREIGN KEY (reviewed_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 업체 등록 신청';

CREATE TABLE legacy_sign_mappings (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '레거시 식별자 매핑 번호',
  source_table VARCHAR(60) NOT NULL COMMENT '레거시 원본 테이블 이름',
  source_record_id VARCHAR(80) NOT NULL COMMENT '레거시 원본 레코드 식별자',
  business_idx BIGINT UNSIGNED NULL COMMENT '이관 대상 업체 식별 번호',
  portfolio_idx BIGINT UNSIGNED NULL COMMENT '이관 대상 시공 사례 식별 번호',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '매핑 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_legacy_sign_mappings_source (source_table, source_record_id),
  UNIQUE KEY uq_legacy_sign_mappings_business (business_idx), UNIQUE KEY uq_legacy_sign_mappings_portfolio (portfolio_idx),
  CONSTRAINT fk_legacy_sign_mappings_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_legacy_sign_mappings_portfolio FOREIGN KEY (portfolio_idx) REFERENCES business_portfolios (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='레거시 간판 업체와 사례 매핑';
