export type SiteSnippet = { kind: 'script'; src?: string; code?: string; id: string; async?: boolean; defer?: boolean; type?: 'module' } | { kind: 'noscript'; html: string };
export type PublicSiteSettings = {
  siteName: string; defaultTitle: string; titleSuffix: string; description: string; keywords: string | null;
  canonicalUrl: string | null; allowIndexing: boolean; ogSiteName: string | null; ogTitle: string | null;
  ogDescription: string | null; ogImageUrl: string | null; faviconUrl: string | null;
  appleTouchIconUrl: string | null; androidIcon192Url: string | null; androidIcon512Url: string | null; maskableIconUrl: string | null;
  businessCompanyName: string | null; businessRepresentativeName: string | null; businessRegistrationNumber: string | null;
  mailOrderBusinessNumber: string | null;
  businessAddress: string | null; businessContact: string | null; businessEmail: string | null;
  extraMeta: Array<{ name: string; content: string }>;
  head: SiteSnippet[]; bodyStart: SiteSnippet[]; bodyEnd: SiteSnippet[];
};

export const fallbackSiteSettings: PublicSiteSettings = {
  siteName: '오픈다모아', defaultTitle: '오픈다모아', titleSuffix: ' | 오픈다모아',
  description: '매장 오픈에 필요한 업체를 한곳에서', keywords: null, canonicalUrl: null,
  allowIndexing: true, ogSiteName: null, ogTitle: null, ogDescription: null,
  ogImageUrl: null, faviconUrl: null, appleTouchIconUrl: null, androidIcon192Url: null, androidIcon512Url: null, maskableIconUrl: null, extraMeta: [], head: [], bodyStart: [], bodyEnd: [],
  businessCompanyName: null, businessRepresentativeName: null, businessRegistrationNumber: null,
  mailOrderBusinessNumber: null,
  businessAddress: null, businessContact: null, businessEmail: null,
};

export async function getSiteSettings(): Promise<PublicSiteSettings> {
  try {
    const response = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/site-settings`, { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!response.ok) return fallbackSiteSettings;
    return await response.json() as PublicSiteSettings;
  } catch { return fallbackSiteSettings; }
}

export function siteOrigin(settings: PublicSiteSettings): URL {
  const configured = settings.canonicalUrl || process.env.PUBLIC_SITE_URL || process.env.WEB_ORIGIN || 'http://localhost:81';
  try { return new URL(configured); } catch { return new URL('http://localhost:81'); }
}
