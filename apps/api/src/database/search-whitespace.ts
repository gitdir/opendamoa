import { sql } from 'kysely';

// 검색 조건에만 공백을 제거해 띄어쓰기가 다른 원문을 찾는다.
export const compactSearchText = (value: string) => value.replace(/\s+/g, '');
export const compactSearchColumn = (column: string) => sql`REGEXP_REPLACE(${sql.ref(column)}, '[[:space:]]+', '')`;
