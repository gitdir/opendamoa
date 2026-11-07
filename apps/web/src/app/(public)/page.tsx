import { BusinessSection } from '../../components/BusinessSection';
import { MatchPanel } from '../../components/MatchPanel';
import { getPublicApi, toBusiness, type ApiCategory, type BusinessPage } from '../../lib/businessApi';

export default async function Home() {
  let signs: ReturnType<typeof toBusiness>[] = [];
  let pos: ReturnType<typeof toBusiness>[] = [];
  let error = false;
  try {
    const [categories, page] = await Promise.all([getPublicApi<ApiCategory[]>('/categories'), getPublicApi<BusinessPage>('/businesses?pageSize=50')]);
    const businesses = page.items.map(item => toBusiness(item, categories));
    signs = businesses.filter(item => item.category === 'signs').slice(0, 6);
    pos = businesses.filter(item => item.category === 'pos').slice(0, 6);
  } catch { error = true; }

  return <main className="home-main">
    <section className="hero"><div className="hero-copy"><h1 className="hero-title">매장 오픈에 필요한 <span className="hero-emphasis">모든 업체를 한곳에서</span></h1><p className="hero-subtitle">간판, POS, 키오스크, 홈페이지 제작까지 믿을 수 있는 업체를 찾아보세요.</p></div><div className="hero-promo"><p>좋은 간판이</p><p className="hero-promo-title">좋은 시작을 만듭니다.</p><p className="hero-promo-description">믿을 수 있는 간판 전문업체를<br />지금 만나보세요.</p></div><div className="hero-shade" /></section>
    <MatchPanel />
    {error ? <p className="results-empty" role="status">업체 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : <><BusinessSection title="간판업체" businesses={signs} viewAllHref="/signs" /><BusinessSection title="POS · 키오스크" businesses={pos} /></>}
  </main>;
}
