ALTER TABLE businesses ADD COLUMN paid_until DATETIME(6) NULL COMMENT '유료 노출 종료 UTC 일시';

CREATE TABLE paid_business_settings (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '설정 식별 번호',
  bank_name VARCHAR(100) NOT NULL DEFAULT '' COMMENT '입금 은행명',
  account_number VARCHAR(100) NOT NULL DEFAULT '' COMMENT '입금 계좌번호',
  account_holder VARCHAR(100) NOT NULL DEFAULT '' COMMENT '예금주',
  instructions TEXT NULL COMMENT '계좌 이체 안내',
  updated_by_user_idx BIGINT UNSIGNED NULL COMMENT '마지막 수정 관리자 식별 번호',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '마지막 수정 일시',
  PRIMARY KEY (idx),
  CONSTRAINT fk_paid_settings_admin FOREIGN KEY (updated_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='유료 업체 입금 설정';
INSERT INTO paid_business_settings (idx) VALUES (1);

CREATE TABLE paid_business_plans (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '요금제 식별 번호',
  period_months TINYINT UNSIGNED NOT NULL COMMENT '이용 기간 개월 수',
  original_price BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '정가 원',
  discount_amount BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '할인 금액 원',
  PRIMARY KEY (idx), UNIQUE KEY uq_paid_plan_period (period_months)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='유료 업체 기간별 요금제';
INSERT INTO paid_business_plans (period_months) VALUES (3),(6),(12);

CREATE TABLE paid_business_applications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '유료 신청 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 업체 식별 번호',
  applicant_user_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 계정 식별 번호',
  period_months TINYINT UNSIGNED NOT NULL COMMENT '신청 기간 개월 수',
  original_price BIGINT UNSIGNED NOT NULL COMMENT '신청 당시 정가 원',
  discount_amount BIGINT UNSIGNED NOT NULL COMMENT '신청 당시 할인 금액 원',
  final_amount BIGINT UNSIGNED NOT NULL COMMENT '신청 당시 입금 금액 원',
  depositor_name VARCHAR(100) NOT NULL COMMENT '입금자 이름',
  bank_name VARCHAR(100) NOT NULL COMMENT '신청 당시 은행명',
  account_number VARCHAR(100) NOT NULL COMMENT '신청 당시 계좌번호',
  account_holder VARCHAR(100) NOT NULL COMMENT '신청 당시 예금주',
  instructions TEXT NULL COMMENT '신청 당시 입금 안내',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '신청 심사 상태',
  pending_business_idx BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status_code='pending' THEN business_idx ELSE NULL END) STORED COMMENT '중복 대기 신청 제한용 업체 식별 번호',
  rejection_reason TEXT NULL COMMENT '반려 사유',
  payment_confirmed_at DATETIME(6) NULL COMMENT '입금 확인 UTC 일시',
  confirmed_amount BIGINT UNSIGNED NULL COMMENT '관리자 확인 입금액 원',
  reviewed_by_user_idx BIGINT UNSIGNED NULL COMMENT '심사 관리자 식별 번호',
  approved_at DATETIME(6) NULL COMMENT '승인 UTC 일시',
  resulting_paid_until DATETIME(6) NULL COMMENT '승인 후 유료 종료 UTC 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '신청 UTC 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '수정 UTC 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_paid_pending_business (pending_business_idx),
  KEY ix_paid_applications_status_created (status_code, created_at, idx),
  KEY ix_paid_applications_business_created (business_idx, created_at),
  CONSTRAINT fk_paid_application_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_paid_application_applicant FOREIGN KEY (applicant_user_idx) REFERENCES users (idx),
  CONSTRAINT fk_paid_application_reviewer FOREIGN KEY (reviewed_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체별 유료 등록 신청과 입금 심사 이력';
