ALTER TABLE toss_pos_leads
  ADD COLUMN duplicate_phone_days_ago INT UNSIGNED NULL COMMENT '동일 휴대전화 직전 상담 접수 경과 일수' AFTER duplicate_28d;
