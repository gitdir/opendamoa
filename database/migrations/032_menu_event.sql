ALTER TABLE menu_items
  ADD COLUMN is_event TINYINT(1) NOT NULL DEFAULT 0 COMMENT '메뉴 EVENT 표시 여부' AFTER is_visible;
