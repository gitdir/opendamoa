-- 기존 닉네임 중복 여부를 먼저 확인한다. 중복 계정은 자동 변경하지 않는다.
ALTER TABLE users
  MODIFY COLUMN login_id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_general_ci NULL COMMENT '비밀번호 로그인 아이디',
  MODIFY COLUMN email VARCHAR(255) NULL COMMENT '인증된 연락 및 복구 이메일',
  ADD UNIQUE KEY uq_users_display_name (display_name);
