-- 관리자 계정은 유형을 두지 않고, 일반·사업자 회원의 유형만 가입 시 기록한다.
ALTER TABLE users
  ADD COLUMN member_type VARCHAR(20) NULL COMMENT '회원 가입 유형' AFTER role_code,
  ADD CONSTRAINT chk_users_member_type CHECK (
    (role_code = 'admin' AND member_type IS NULL) OR
    (role_code IN ('user', 'partner') AND member_type IN ('general', 'business'))
  );

CREATE TABLE partner_applications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '사업자회원 신청 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 회원 식별 번호',
  business_idx BIGINT UNSIGNED NULL COMMENT '승인 연결 업체 식별 번호',
  business_name VARCHAR(150) NOT NULL COMMENT '신청 업체 이름',
  business_registration_number CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '사업자등록번호 숫자',
  certificate_storage_key VARCHAR(255) NOT NULL COMMENT '비공개 등록증 저장 키',
  contact_name VARCHAR(100) NOT NULL COMMENT '담당자 이름',
  contact_phone VARCHAR(30) NOT NULL COMMENT '담당자 연락처',
  address VARCHAR(255) NULL COMMENT '신청 업체 주소',
  notes TEXT NULL COMMENT '추가 요청 내용',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '신청 심사 상태 코드',
  rejection_reason VARCHAR(1000) NULL COMMENT '신청 반려 사유',
  reviewed_by_user_idx BIGINT UNSIGNED NULL COMMENT '심사 관리자 식별 번호',
  reviewed_at DATETIME(6) NULL COMMENT '신청 심사 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '신청 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '신청 수정 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_partner_applications_user (user_idx),
  KEY ix_partner_applications_status (status_code, created_at),
  KEY ix_partner_applications_business (business_idx),
  CONSTRAINT chk_partner_applications_status CHECK (status_code IN ('pending', 'approved', 'rejected')),
  CONSTRAINT fk_partner_applications_user FOREIGN KEY (user_idx) REFERENCES users (idx),
  CONSTRAINT fk_partner_applications_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_partner_applications_reviewer FOREIGN KEY (reviewed_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사업자회원 등록 심사 신청';
