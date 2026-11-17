-- 기존 간판 포트폴리오에 저장된 별도 문자열 값도 스타일1에서 계속 선택·표시할 수 있게 보존한다.
INSERT IGNORE INTO portfolio_style_options (group_idx,value,label,display_order)
SELECT g.idx,legacy.value,legacy.value,1000+ROW_NUMBER() OVER (ORDER BY legacy.value)
FROM portfolio_style_groups g
JOIN (
  SELECT DISTINCT jt.value
  FROM business_portfolios p
  JOIN JSON_TABLE(p.style_tags,'$[*]' COLUMNS(value VARCHAR(100) PATH '$')) jt
  WHERE jt.value<>'' AND CHAR_LENGTH(jt.value)<=100 AND (
    EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=p.business_idx AND c.code='signs')
    OR EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=p.business_idx AND lm.source_table='gg5_write_sign')
  )
) legacy
LEFT JOIN portfolio_style_options existing ON existing.group_idx=g.idx AND existing.value=legacy.value COLLATE utf8mb4_0900_ai_ci
WHERE g.name='스타일1' AND existing.idx IS NULL;
