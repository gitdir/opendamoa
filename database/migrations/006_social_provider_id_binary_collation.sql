ALTER TABLE user_social_accounts
  MODIFY COLUMN provider_user_id VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL COMMENT '제공자 사용자 식별자';
