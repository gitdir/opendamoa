CREATE TABLE admin_sessions (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '관리자 세션 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '관리자 사용자 식별 번호',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '세션 토큰 해시',
  expires_at DATETIME(6) NOT NULL COMMENT '세션 만료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '세션 생성 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_admin_sessions_token_hash (token_hash),
  KEY ix_admin_sessions_user (user_idx),
  KEY ix_admin_sessions_expiry (expires_at),
  CONSTRAINT fk_admin_sessions_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='관리자 로그인 세션';
