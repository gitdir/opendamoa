import { Fragment, Suspense } from 'react';
import { BusinessSection } from '../../components/BusinessSection';
import { BusinessGridSkeleton, BusinessSearchSkeleton } from '../../components/PublicSkeletons';
import { PublicLoadingOverlay } from '../../components/PublicLoadingOverlay';
import { HomeBusinessSearch } from '../../components/HomeBusinessSearch';
import { RollingHero } from '../../components/RollingHero';
import { HomeStructuredData } from '../../components/PublicStructuredData';
import { getPublicApi, toBusiness, type ApiCategory, type BusinessPage } from '../../lib/businessApi';
import { getSiteSettings } from '../../lib/siteSettings';

export const metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const stories = getPublicApi<HomeStory[]>('/boards/story/latest').catch(() => []);
  const settings = await getSiteSettings();
  return <main className="home-main">
    <HomeStructuredData settings={settings} />
    <RollingHero />
    <Suspense fallback={<>
      <BusinessSearchSkeleton />
      <BusinessGridSkeleton />
      <PublicLoadingOverlay />
    </>}>
      <HomeDirectory stories={stories} />
    </Suspense>
  </main>;
}

type HomeStory = { idx: number; title: string; thumbnail: string | null };

async function HomeStories({ stories }: { stories: Promise<HomeStory[]> }) {
  const posts = await stories;
  if (!posts.length) return null;
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

  return <section className="business-section home-stories" aria-labelledby="home-stories-title">
    <div className="business-section-header">
      <h2 className="business-section-title" id="home-stories-title">스토리</h2>
      <a href="/boards/story" className="business-view-all">전체보기 ›</a>
    </div>
    <div className="home-story-row">
      {posts.map(post => <a className="home-story-card" key={post.idx} href={`/boards/story/${post.idx}`}>
        <img src={post.thumbnail ? `${api}${post.thumbnail}` : '/images/board-placeholder.svg'} alt="" loading="lazy" />
        <span>{post.title}</span>
      </a>)}
    </div>
  </section>;
}

async function HomeDirectory({ stories }: { stories: Promise<HomeStory[]> }) {
  type Menu = { groupCode: string; targetType: string; categoryIdx: number | null; parentIdx: number | null };
  type HomeMenu = { idx: number; label: string; categoryIdx: number | null; categoryCode: string | null; href: string };
  type Region = { code: string; name: string; displayName: string; districts: string[] };
  const [menus, regions] = await Promise.all([
    getPublicApi<Menu[]>('/navigation').catch(() => []),
    getPublicApi<Region[]>('/businesses/regions').catch(() => []),
  ]);
  let searchCategories: { code: string; name: string }[] = [];
  let homeSections: { idx: number; code: string; title: string; href?: string; businesses: ReturnType<typeof toBusiness>[] }[] = [];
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
      return { idx: menu.idx, code: category.code, title: category.code === 'signs' ? '간판업체' : category.code === 'pos' ? 'POS · 키오스크' : menu.label, href: category.code === 'pos' ? undefined : menu.href, businesses: page.items.map(item => toBusiness(item, categories)) };
    }));
  } catch { error = true; }

  const storySection = <Suspense fallback={null}><HomeStories stories={stories} /></Suspense>;
  const interiorIndex = homeSections.findIndex(section => section.code === 'interior');
  return <>
    <HomeBusinessSearch categories={searchCategories} regions={regions} />
    {error ? <p className="results-empty" role="status">업체 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : homeSections.map((section, index) => <Fragment key={section.idx}>
      <BusinessSection title={section.title} businesses={section.businesses} viewAllHref={section.href} />
      {index === interiorIndex && storySection}
    </Fragment>)}
    {interiorIndex === -1 && storySection}
  </>;
}
