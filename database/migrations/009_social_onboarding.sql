ALTER TABLE users
  MODIFY COLUMN password_hash VARCHAR(255) NULL COMMENT '비밀번호 해시 또는 소셜 전용 계정의 빈 값',
  ADD COLUMN terms_accepted_at DATETIME(6) NULL COMMENT '이용약관 동의 일시',
  ADD COLUMN privacy_accepted_at DATETIME(6) NULL COMMENT '개인정보 수집 이용 동의 일시',
  ADD COLUMN marketing_accepted_at DATETIME(6) NULL COMMENT '선택 마케팅 수신 동의 일시';

CREATE TABLE pending_social_auth (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '소셜 인증 대기 식별 번호',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '인증 대기 토큰 해시',
  provider VARCHAR(20) NOT NULL COMMENT '소셜 제공자 코드',
  provider_user_id VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL COMMENT '제공자 사용자 식별자',
  suggested_name VARCHAR(100) NULL COMMENT '제공자 추천 표시 이름',
  suggested_email VARCHAR(255) NULL COMMENT '제공자 추천 이메일',
  expires_at DATETIME(6) NOT NULL COMMENT '인증 대기 만료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '인증 대기 생성 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_pending_social_auth_token (token_hash),
  KEY ix_pending_social_auth_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='소셜 계정 연결 대기 정보';
