CREATE TABLE IF NOT EXISTS story_ai_publications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'AI 스토리 발행 작업 번호',
  seoul_date DATE NOT NULL COMMENT '서울 시간 기준 발행 대상일',
  post_idx BIGINT UNSIGNED NULL COMMENT '발행된 스토리 게시글 번호',
  status_code VARCHAR(20) NOT NULL COMMENT '생성 작업 상태',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '해당 날짜 외부 호출 시도 횟수',
  started_at DATETIME(3) NOT NULL COMMENT '최근 시도 시작 시각 UTC',
  ended_at DATETIME(3) NULL COMMENT '최근 시도 종료 시각 UTC',
  stage VARCHAR(32) NOT NULL COMMENT '최근 처리 단계',
  topic VARCHAR(180) NULL COMMENT '선정 주제',
  research JSON NULL COMMENT '출처 URL과 조사 시각 및 주제 선정 근거',
  error_code VARCHAR(80) NULL COMMENT '실패 분류 코드',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_story_ai_seoul_date (seoul_date),
  KEY ix_story_ai_post (post_idx),
  CONSTRAINT fk_story_ai_post FOREIGN KEY (post_idx) REFERENCES board_posts (idx) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='서울 날짜별 AI 스토리 생성과 발행 기록';
