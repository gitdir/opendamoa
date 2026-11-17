import { getSiteSettings } from './siteSettings';

export const SITEMAP_CHUNK_SIZE = 10000;
export type SitemapKind = 'business' | 'portfolio' | 'post';
export const sitemapKinds: SitemapKind[] = ['business', 'portfolio', 'post'];
export type SitemapEntry = { path: string; lastmod?: string };
export type SitemapSummary = { counts: Record<SitemapKind, number>; paths: string[] };

export async function sitemapOrigin(): Promise<string> {
  const settings = await getSiteSettings();
  const configured = settings.canonicalUrl || process.env.PUBLIC_SITE_URL;
  if (!configured || !settings.allowIndexing) throw new Error('Production sitemap origin is not configured or indexing is disabled');
  const url = new URL(configured);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash || /^(localhost|127\.0\.0\.1|.*\.local)$/i.test(url.hostname)) throw new Error('A public HTTPS canonical origin is required');
  return url.origin;
}

async function sitemapApi<T>(path: string): Promise<T> {
  const response = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/sitemap-data${path}`, { next: { revalidate: 900 }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Sitemap data request failed: ${response.status}`);
  return response.json() as Promise<T>;
}

export function sitemapSummary() { return sitemapApi<SitemapSummary>('/summary'); }
export function sitemapEntries(kind: SitemapKind, offset: number, limit: number) { return sitemapApi<SitemapEntry[]>(`/entries?kind=${kind}&offset=${offset}&limit=${limit}`); }

function escapeXml(value: string) { return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]!); }
export function sitemapXml(origin: string, entries: SitemapEntry[]): string {
  const unique = new Map(entries.map(entry => [entry.path, entry]));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...unique.values()].map(entry => `<url><loc>${escapeXml(new URL(entry.path, origin).href)}</loc>${entry.lastmod && !Number.isNaN(Date.parse(entry.lastmod)) ? `<lastmod>${new Date(entry.lastmod).toISOString()}</lastmod>` : ''}</url>`).join('')}</urlset>`;
}
export function sitemapIndexXml(origin: string, paths: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map(path => `<sitemap><loc>${escapeXml(new URL(path, origin).href)}</loc></sitemap>`).join('')}</sitemapindex>`;
}
export const xmlHeaders = { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=60' };
