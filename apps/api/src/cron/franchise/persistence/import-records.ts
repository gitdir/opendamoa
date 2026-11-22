import type { FranchiseDataset } from '../franchise-collector.service';

export type SourceValue = string | number | null;

interface ImportDefinition {
  table: string;
  identity: readonly string[];
  text: readonly string[];
  number: readonly string[];
}

// 수집은 이 원본 테이블만 갱신한다. 향후 관리자 표시값은 별도로 저장해 조회 시 우선하고,
// Cron에서도 관리자 값을 덮어쓰지 않는다. 식별번호 없는 통계는 원본 명칭 조합만 보존한다.
export const importDefinitions = {
  'brands': {
    table: 'franchise_brands',
    identity: ['brandMnno', 'brandNm'],
    text: [
      'brandMnno', 'jnghdqrtrsMnno', 'brno', 'crno',
      'jnghdqrtrsRprsvNm', 'brandNm', 'indutyLclasNm', 'indutyMlsfcNm',
      'majrGdsNm', 'jngBizStrtDate', 'corpNm',
    ],
    number: [],
  },
  'headquarters': {
    table: 'franchise_headquarters',
    identity: ['jnghdqrtrsMnno'],
    text: [
      'jnghdqrtrsMnno', 'jnghdqrtrsConmNm', 'brno', 'crno',
      'indvdlCorpSeCd', 'bzmnRgsDate', 'corpRgDate', 'jnghdqrtrsRprsTelno',
      'jnghdqrtrsRprsFxno', 'jnghdqrtrsRprsvNm', 'jnghdqrtrsOzip', 'lctnAddr',
      'lctnDaddr', 'jngInstNm', 'entScaleNm', 'hmpgUrladr',
      'areaNm',
    ],
    number: ['brandCnt', 'affltsCnt'],
  },
  'startup-costs': {
    table: 'franchise_startup_costs',
    identity: ['brandNm', 'corpNm', 'indutyLclasNm', 'indutyMlsfcNm'],
    text: [
      'brandNm', 'corpNm', 'indutyLclasNm', 'indutyMlsfcNm',
    ],
    number: ['jngBzmnJngAmt', 'jngBzmnEduAmt', 'jngBzmnAssrncAmt', 'jngBzmnEtcAmt', 'smtnAmt'],
  },
  'stores': {
    table: 'franchise_store_stats',
    identity: ['brandNm', 'corpNm', 'indutyLclasNm', 'indutyMlsfcNm'],
    text: [
      'brandNm', 'corpNm', 'indutyLclasNm', 'indutyMlsfcNm',
    ],
    number: ['frcsCnt', 'newFrcsRgsCnt', 'ctrtEndCnt', 'ctrtCncltnCnt', 'nmChgCnt', 'avrgSlsAmt', 'arUnitAvrgSlsAmt'],
  },
  'operating-costs': {
    table: 'franchise_operating_costs',
    identity: ['brandMnno', 'bndCtSn'],
    text: [
      'brandMnno', 'jnghdqrtrsMnno', 'bndCtSeNm', 'bndCtGiveTrgtNm',
      'bndCtGiveAmtCn', 'bndCtGiveDdlnDateCn', 'bndCtGvbkCndCn', 'bndCtGvbkImprtyRsnCn',
    ],
    number: ['bndCtSn'],
  },
  'brand-allotments': {
    table: 'franchise_brand_allotments',
    identity: ['brandMnno'],
    // 공개 범위와 단위에는 비공개 문구나 기호가 포함될 수 있어 원본 문자열만 저장한다.
    text: [
      'brandMnno', 'jnghdqrtrsMnno', 'brandNm', 'indutyLclasNm', 'indutyMlsfcNm',
      'jngAmtScopeVal', 'eduAmtScopeVal', 'assrncAmtScopeVal', 'etcAmtScopeVal', 'smtnAmtScopeVal',
      'crrncyUnitCdNm',
    ],
    number: [],
  },
} satisfies Record<FranchiseDataset, ImportDefinition>;

export class FranchiseImportError extends Error {}

export function recordObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new FranchiseImportError('원본 응답 객체 형식 오류');
  }
  return value as Record<string, unknown>;
}

export function fieldColumn(field: string): string {
  return field.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase());
}

export function importColumns(dataset: FranchiseDataset): string[] {
  const { text, number } = importDefinitions[dataset];
  return [...text, ...number].map(fieldColumn);
}

export function mapImportRow(dataset: FranchiseDataset, value: unknown, yearField: string, year: string) {
  const source = recordObject(value);
  if (source[yearField] !== year) throw new FranchiseImportError('응답 기준연도 불일치');
  const definition: ImportDefinition = importDefinitions[dataset];
  const fields: Record<string, SourceValue> = {};
  for (const field of definition.text) {
    const value = source[field];
    if (value !== null && typeof value !== 'string') {
      throw new FranchiseImportError(`원본 문자열 필드 형식 오류 (${field})`);
    }
    fields[field] = value;
  }
  for (const field of definition.number) {
    const value = source[field];
    if (value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value))) {
      throw new FranchiseImportError(`원본 숫자 필드 형식 오류 (${field})`);
    }
    fields[field] = value as number | null;
  }
  const identity = definition.identity.map(field => fields[field]);
  const requiredIdentity = dataset === 'startup-costs' || dataset === 'stores' ? [fields.brandNm] : identity;
  if (requiredIdentity.some(value => value == null || (typeof value === 'string' && !value.trim()))) {
    throw new FranchiseImportError('원본 식별값 누락');
  }
  if (dataset === 'startup-costs' || dataset === 'stores') {
    if (identity.some(value => typeof value === 'string' && [...value].length > 191)) {
      throw new FranchiseImportError('통계 원본 식별값 길이 초과');
    }
  }
  return { key: JSON.stringify(identity), values: Object.values(fields) };
}

export type ImportRow = ReturnType<typeof mapImportRow>;

export function sameSource(left: SourceValue[], right: SourceValue[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
