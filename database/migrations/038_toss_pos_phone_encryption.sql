ALTER TABLE toss_pos_leads
  MODIFY COLUMN mobile_phone VARCHAR(20) NULL COMMENT '이관 전 휴대전화 임시 보관',
  ADD COLUMN mobile_phone_encrypted TEXT NULL COMMENT 'AES-256-GCM 암호화 휴대전화',
  ADD COLUMN mobile_phone_last4 CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '휴대전화 끝 네 자리',
  ADD KEY ix_toss_pos_leads_phone_last4 (mobile_phone_last4);
