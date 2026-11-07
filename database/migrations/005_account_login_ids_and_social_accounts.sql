-- 기존 사용자 0행을 확인한 로컬 OpenDamoa 데이터베이스에 적용
ALTER TABLE users
  ADD COLUMN login_id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '계정 로그인 아이디' AFTER user_code,
  MODIFY COLUMN email VARCHAR(255) NOT NULL COMMENT '연락 및 복구 이메일',
  MODIFY COLUMN password_hash VARCHAR(255) NOT NULL COMMENT '비밀번호 해시',
  ADD UNIQUE KEY uq_users_login_id (login_id);

CREATE TABLE user_social_accounts (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '소셜 계정 연결 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '연결 사용자 식별 번호',
  provider VARCHAR(20) NOT NULL COMMENT '소셜 제공자 코드',
  provider_user_id VARCHAR(128) NOT NULL COMMENT '제공자 사용자 식별자',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '소셜 계정 연결 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '소셜 계정 수정 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_user_social_provider_identity (provider, provider_user_id),
  UNIQUE KEY uq_user_social_user_provider (user_idx, provider),
  CONSTRAINT fk_user_social_accounts_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 소셜 계정 연결';
