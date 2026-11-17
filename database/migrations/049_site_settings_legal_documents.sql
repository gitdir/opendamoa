ALTER TABLE site_settings
  ADD COLUMN privacy_policy LONGTEXT NULL COMMENT '개인정보처리방침 본문',
  ADD COLUMN terms_of_service LONGTEXT NULL COMMENT '이용약관 본문';
