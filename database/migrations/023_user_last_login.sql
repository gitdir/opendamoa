ALTER TABLE users ADD COLUMN last_login_at DATETIME(6) NULL COMMENT '마지막 로그인 일시' AFTER updated_at;
