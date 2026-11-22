import type { FranchiseCollectorService, FranchiseDataset } from '../franchise-collector.service';
import { franchiseEndpoints } from '../franchise-endpoints';
import { FranchiseImportError, importDefinitions, mapImportRow, recordObject, sameSource, type ImportRow } from './import-records';

export const maxImportIds = 50;
const maxRequests = 100;
const pageSize = 1000;

function integer(value: unknown): number {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
    throw new FranchiseImportError('페이지 숫자 형식 오류');
  }
  return n;
}

export async function collectImportRows(
  collector: FranchiseCollectorService, dataset: FranchiseDataset, year: string,
  ids: string[], countFetched: (count: number) => void,
) {
  const endpoint = franchiseEndpoints[dataset];
  const idField = 'requiredId' in endpoint ? endpoint.requiredId : undefined;
  const rows = new Map<string, ImportRow>();
  const brands = new Map<string, { first: ImportRow; variants: Set<string>; fields: Set<string> }>();
  let duplicateRows = 0;
  let requests = 0;
  for (const id of idField ? ids : [undefined]) {
    let total = 0;
    let size = 0;
    let fetched = 0;
    for (let page = 1; ; page++) {
      if (++requests > maxRequests) throw new FranchiseImportError('실행당 페이지 요청 한도 초과');
      const query: Record<string, string> = { [endpoint.year]: year, pageNo: String(page), numOfRows: String(pageSize) };
      if (idField && id !== undefined) query[idField] = id;
      const body = recordObject(JSON.parse(await collector.collect(dataset, query)));
      if (body.resultCode !== '00') {
        const code = typeof body.resultCode === 'string' && /^\d{1,5}$/.test(body.resultCode) ? body.resultCode : '미확인';
        throw new FranchiseImportError(`공공데이터 API 결과 코드 오류 (${code})`);
      }
      const reportedTotal = integer(body.totalCount);
      const reportedSize = integer(body.numOfRows);
      if (page === 1) {
        total = reportedTotal;
        size = reportedSize;
      }
      if (integer(body.pageNo) !== page || size < 1 || size > pageSize ||
          size !== reportedSize || total !== reportedTotal) {
        throw new FranchiseImportError('수집 중 페이지 정보 불일치');
      }
      const remainingPages = Math.ceil(total / size) - page;
      if (requests + remainingPages > maxRequests) throw new FranchiseImportError('실행당 페이지 요청 한도 초과');
      if (!Array.isArray(body.items) || body.items.length !== Math.min(size, total - fetched)) {
        throw new FranchiseImportError('페이지 항목 수 불일치');
      }
      fetched += body.items.length;
      countFetched(body.items.length);
      for (const item of body.items) {
        if (idField && recordObject(item)[idField] !== id) throw new FranchiseImportError('응답 관리번호 불일치');
        const row = mapImportRow(dataset, item, endpoint.year, year);
        const key = row.key;
        if (dataset === 'brands') {
          const variant = JSON.stringify(row.values);
          const group = brands.get(key);
          if (!group) {
            brands.set(key, { first: row, variants: new Set([variant]), fields: new Set() });
          } else if (group.variants.has(variant)) {
            duplicateRows++;
          } else {
            group.variants.add(variant);
            importDefinitions.brands.text.forEach((field, index) => {
              if (row.values[index] !== group.first.values[index]) group.fields.add(field);
            });
          }
          continue;
        }
        const prior = rows.get(key);
        if (prior && dataset === 'brand-allotments') {
          // 브랜드·연도 단위의 유일성이 깨지면 원본 행을 임의 선택하지 않고 배치 전체를 중단한다.
          throw new FranchiseImportError(`부담금 원본의 브랜드·연도 중복 (${id}, ${year})`);
        }
        // 동일 원본 행은 한 번만 저장하고, 같은 식별값의 서로 다른 행은 임의 병합하지 않는다.
        if (prior && !sameSource(prior.values, row.values)) {
          throw new FranchiseImportError('동일 원본 식별값에 서로 다른 응답 행 존재');
        }
        rows.set(key, row);
      }
      if (fetched === total) break;
    }
  }
  // 동일한 원본만 접고, 서로 다른 본부·사업자 정보가 함께 오면 최신 또는 정본임을 판별할 근거가 없다.
  const conflicts = [];
  for (const [identity, group] of brands) {
    if (group.fields.size) conflicts.push({ identity, fields: [...group.fields].sort(), reason: 'source' as const });
    else rows.set(identity, group.first);
  }
  return { rows: [...rows.values()], duplicateRows, conflicts };
}
