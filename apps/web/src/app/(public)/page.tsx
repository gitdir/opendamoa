import { Suspense } from 'react';
import { BusinessSection } from '../../components/BusinessSection';
import { BusinessGridSkeleton, BusinessSearchSkeleton } from '../../components/PublicSkeletons';
import { HomeBusinessSearch } from '../../components/HomeBusinessSearch';
import { RollingHero } from '../../components/RollingHero';
import { HomeStructuredData } from '../../components/PublicStructuredData';
import { getPublicApi, toBusiness, type ApiCategory, type BusinessPage } from '../../lib/businessApi';

export const metadata = { alternates: { canonical: '/' } };

export default function Home() {
  return <main className="home-main">
    <HomeStructuredData />
    <RollingHero />
    <Suspense fallback={<>
      <BusinessSearchSkeleton />
      <BusinessGridSkeleton />
    </>}>
      <HomeDirectory />
    </Suspense>
  </main>;
}

async function HomeDirectory() {
  type Menu = { groupCode: string; targetType: string; categoryIdx: number | null; parentIdx: number | null };
  type HomeMenu = { idx: number; label: string; categoryIdx: number | null; categoryCode: string | null; href: string };
  type Region = { code: string; name: string; displayName: string; districts: string[] };
  const [menus, regions] = await Promise.all([
    getPublicApi<Menu[]>('/navigation').catch(() => []),
    getPublicApi<Region[]>('/businesses/regions').catch(() => []),
  ]);
  let searchCategories: { code: string; name: string }[] = [];
  let homeSections: { idx: number; title: string; href?: string; businesses: ReturnType<typeof toBusiness>[] }[] = [];
  let error = false;
  try {
    const [categories, homeMenus] = await Promise.all([getPublicApi<ApiCategory[]>('/categories'), getPublicApi<HomeMenu[]>('/navigation/home-sections')]);
    const activeById = new Map(categories.map(category => [category.idx, category]));
    const businessMenus = menus.filter(menu => menu.groupCode === 'business' && menu.targetType === 'category' && menu.parentIdx === null);
    searchCategories = businessMenus.flatMap(menu => menu.categoryIdx == null ? [] : [activeById.get(menu.categoryIdx)].filter((category): category is ApiCategory => Boolean(category))).map(category => ({ code: category.code, name: category.name }));
    homeSections = await Promise.all(homeMenus.flatMap(menu => {
      const category = menu.categoryIdx == null ? null : activeById.get(menu.categoryIdx);
      return category ? [{ menu, category }] : [];
    }).map(async ({ menu, category }) => {
      const page = await getPublicApi<BusinessPage>(`/businesses?category=${encodeURIComponent(category.code)}&pageSize=6`);
      return { idx: menu.idx, title: category.code === 'signs' ? '간판업체' : category.code === 'pos' ? 'POS · 키오스크' : menu.label, href: category.code === 'pos' ? undefined : menu.href, businesses: page.items.map(item => toBusiness(item, categories)) };
    }));
  } catch { error = true; }

  return <>
    <HomeBusinessSearch categories={searchCategories} regions={regions} />
    {error ? <p className="results-empty" role="status">업체 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : homeSections.map(section => <BusinessSection key={section.idx} title={section.title} businesses={section.businesses} viewAllHref={section.href} />)}
  </>;
}
