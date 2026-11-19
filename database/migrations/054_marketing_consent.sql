ALTER TABLE site_settings
  ADD COLUMN marketing_consent LONGTEXT NULL COMMENT '마케팅 정보 수신 동의 본문',
  ADD COLUMN marketing_consent_format VARCHAR(10) NOT NULL DEFAULT 'html' COMMENT '마케팅 동의 본문 형식',
  ADD COLUMN marketing_consent_published TINYINT(1) NOT NULL DEFAULT 0 COMMENT '마케팅 동의 문서 게시 여부';

ALTER TABLE users
  ADD COLUMN marketing_withdrawn_at DATETIME(6) NULL COMMENT '마케팅 수신 동의 철회 일시',
  ADD COLUMN marketing_document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '수락한 마케팅 문서 해시';

CREATE TABLE user_marketing_consent_events (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '마케팅 동의 이력 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '사용자 식별 번호',
  action_code VARCHAR(20) NOT NULL COMMENT '동의 또는 철회 코드',
  document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '동의 문서 해시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '상태 변경 일시',
  PRIMARY KEY (idx),
  KEY ix_marketing_events_user_created (user_idx, created_at),
  CONSTRAINT fk_marketing_events_user FOREIGN KEY (user_idx) REFERENCES users (idx),
  CONSTRAINT chk_marketing_events_action CHECK (action_code IN ('opt_in', 'withdraw'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 마케팅 수신 동의 변경 이력';
