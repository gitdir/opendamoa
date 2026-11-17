-- 기존 웹사이트 주소를 최대 5개 공통 링크 목록의 첫 항목으로 옮긴다.
-- 5개가 이미 차 있는 충돌 행은 보존하고 수동 검토 대상으로 남긴다.
UPDATE businesses
SET sns_links = CASE
  WHEN COALESCE(JSON_CONTAINS(sns_links, JSON_QUOTE(website_url)), 0) = 1 THEN sns_links
  ELSE JSON_MERGE_PRESERVE(JSON_ARRAY(website_url), COALESCE(sns_links, JSON_ARRAY()))
END,
website_url = NULL
WHERE website_url IS NOT NULL
  AND website_url <> ''
  AND (COALESCE(JSON_CONTAINS(sns_links, JSON_QUOTE(website_url)), 0) = 1
       OR COALESCE(JSON_LENGTH(sns_links), 0) < 5);
