ALTER TABLE site_settings
  ADD COLUMN privacy_policy_format VARCHAR(10) NOT NULL DEFAULT 'text' COMMENT '개인정보처리방침 본문 형식' AFTER privacy_policy,
  ADD COLUMN terms_of_service_format VARCHAR(10) NOT NULL DEFAULT 'text' COMMENT '이용약관 본문 형식' AFTER terms_of_service;
