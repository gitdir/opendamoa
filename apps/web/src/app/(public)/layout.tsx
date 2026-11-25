import { Suspense, type ReactNode } from 'react';
import { Header } from '../../components/Header';
import { Footer } from '../../components/Footer';
import { Container } from '../../components/Container';
import { PageViewTracker } from '../../components/PageViewTracker';
import { SignSecondaryNav } from '../../components/SignSecondaryNav';
import { fixedNavigation, categoryHref, franchiseNavigation } from '../../config/publicNavigation';
import { getPublicApi, PublicApiError, type ApiCategory } from '../../lib/businessApi';
import type { NavigationItem } from '../../config/publicNavigation';
import type { Metadata } from 'next';
import { getSiteSettings, siteOrigin } from '../../lib/siteSettings';
import { PublicSiteSnippets } from '../../components/PublicSiteSnippets';
import { TossPosConsultationModal } from '../../components/TossPosConsultationModal';
import { ScrollToTop } from '../../components/ScrollToTop';
import { TossPosPromoBanner } from '../../components/TossPosPromoBanner';
import { SiteDocument } from '../../components/SiteDocument';

type Menu = NavigationItem;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const base = siteOrigin(settings);
  const image = settings.ogImageUrl ? new URL(settings.ogImageUrl, base).href : undefined;
  return {
    metadataBase: base,
    title: { default: settings.defaultTitle, template: `%s${settings.titleSuffix}` },
    description: settings.description,
    keywords: settings.keywords?.split(',').map(value => value.trim()).filter(Boolean),
    robots: { index: settings.allowIndexing, follow: settings.allowIndexing },
    openGraph: { type: 'website', siteName: settings.ogSiteName || settings.siteName, title: settings.ogTitle || settings.defaultTitle, description: settings.ogDescription || settings.description, ...(image ? { images: [{ url: image, width: 1200, height: 630 }] } : {}) },
    twitter: { card: 'summary_large_image', title: settings.ogTitle || settings.defaultTitle, description: settings.ogDescription || settings.description, ...(image ? { images: [image] } : {}) },
    manifest: '/manifest.webmanifest',
    icons: {
      ...(settings.faviconUrl ? { icon: [{ url: settings.faviconUrl }] } : {}),
      ...((settings.appleTouchIconUrl || settings.faviconUrl?.endsWith('.png')) ? { apple: [{ url: settings.appleTouchIconUrl || settings.faviconUrl! }] } : {}),
    },
    other: Object.fromEntries(settings.extraMeta.map(item => [item.name, item.content])),
  };
}

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const settings = await getSiteSettings();
  let navigation: NavigationItem[];
  try { navigation = await getPublicApi<Menu[]>('/navigation'); }
  catch (error) {
    // 구버전 API의 404에서만 이전 조회 경로를 사용해 숨긴 메뉴가 장애 때 다시 나타나지 않게 한다.
    if (error instanceof PublicApiError && error.status === 404) {
      const categories = await getPublicApi<ApiCategory[]>('/categories').catch(() => []);
      navigation = [...categories.filter(category => category.parentIdx === null).sort((a, b) => a.displayOrder - b.displayOrder || a.idx - b.idx).map(category => ({ label: category.name, href: categoryHref(category.code) })), ...fixedNavigation];
    } else navigation = [...fixedNavigation];
  }
  if (!navigation.some(item => item.href === franchiseNavigation.href)) navigation = [...navigation, franchiseNavigation];
  // 관리자 문서와 루트를 분리해 화면 이동 시 공개 페이지에서 실행된 스크립트도 새 문서에 남지 않게 한다.
  return <SiteDocument>
    <PublicSiteSnippets placement="head" snippets={settings.head} />
    <PublicSiteSnippets placement="body-start" snippets={settings.bodyStart} />
    <Suspense fallback={null}><PageViewTracker /></Suspense>
    <TossPosPromoBanner />
    <Suspense fallback={null}><Header navigation={navigation} /></Suspense>
    <Suspense fallback={null}><SignSecondaryNav navigation={navigation} /></Suspense>
    <Container className="site-main">{children}</Container>
    <TossPosConsultationModal /><Footer settings={settings} navigation={navigation} /><ScrollToTop />
    <PublicSiteSnippets placement="body-end" snippets={settings.bodyEnd} />
  </SiteDocument>;
}
