ALTER TABLE site_settings
  ADD COLUMN apple_touch_icon_url VARCHAR(255) NULL COMMENT '애플 홈 화면 아이콘 주소' AFTER favicon_url,
  ADD COLUMN android_icon_192_url VARCHAR(255) NULL COMMENT '안드로이드 192픽셀 아이콘 주소' AFTER apple_touch_icon_url,
  ADD COLUMN android_icon_512_url VARCHAR(255) NULL COMMENT '안드로이드 512픽셀 아이콘 주소' AFTER android_icon_192_url,
  ADD COLUMN maskable_icon_url VARCHAR(255) NULL COMMENT '마스커블 PWA 아이콘 주소' AFTER android_icon_512_url;
