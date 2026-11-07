import { BusinessSection } from '../../../components/BusinessSection';
import { MatchPanel } from '../../../components/MatchPanel';
import { getPublicApi, toBusiness, type ApiCategory, type BusinessPage } from '../../../lib/businessApi';
import { businessTypes, districtsByRegion, matchBusinesses, type MatchSelection } from '../../../data/matching';

type Query = Record<string, string | string[] | undefined>;
export default async function MatchPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const get = (key: string) => typeof query[key] === 'string' ? query[key] as string : '';
  const selection: MatchSelection = { businessType: get('businessType'), region: get('region'), district: get('district'), openType: get('openType') === 'renewal' ? 'renewal' : 'new' };
  const valid = businessTypes.some(type => type === selection.businessType) && Object.hasOwn(districtsByRegion, selection.region) && (!selection.district || districtsByRegion[selection.region].includes(selection.district));
  let page: BusinessPage | null = null;
  let categories: ApiCategory[] = [];
  let error = false;
  if (valid) {
    const params = new URLSearchParams({ region: selection.region, pageSize: '50' });
    if (selection.district) params.set('district', selection.district);
    try { [page, categories] = await Promise.all([getPublicApi<BusinessPage>(`/businesses?${params}`), getPublicApi<ApiCategory[]>('/categories')]); }
    catch { error = true; }
  }
  const matches = page ? matchBusinesses(selection, page.items.map(item => toBusiness(item, categories))) : [];
  return <main className="results-main"><h1 className="results-title">맞춤 업체 찾기</h1><MatchPanel initial={selection} />{valid ? <><p className="results-summary">선택 조건: {selection.businessType} · {selection.region} {selection.district || '전체'} · {selection.openType === 'new' ? '신규 오픈' : '리뉴얼'}</p><p className="results-summary">오픈 형태는 아직 결과 선별에 반영되지 않습니다.</p>{error ? <p className="results-empty" role="status">업체 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : matches.length ? <>{matches.some(b => b.category === 'signs') && <BusinessSection title="간판업체" businesses={matches.filter(b => b.category === 'signs')} />}{matches.some(b => b.category === 'pos') && <BusinessSection title="POS · 키오스크" businesses={matches.filter(b => b.category === 'pos')} />}{page && page.pagination.totalPages > 1 && <p className="results-empty">첫 50개 업체를 확인했습니다. 추가 결과 조회는 준비 중입니다.</p>}</> : <p className="results-empty">선택한 지역에 등록된 맞춤 업체가 없습니다. 조건을 바꿔 다시 검색해 주세요.</p>}</> : <p className="results-empty">업종과 지역을 선택해 검색해 주세요.</p>}</main>;
}
