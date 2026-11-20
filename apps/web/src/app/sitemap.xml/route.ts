import { sitemapIndexXml, sitemapKinds, sitemapOrigin, sitemapSummary, SITEMAP_CHUNK_SIZE, xmlHeaders } from '../../lib/sitemap';

export async function GET() {
  try {
    const [origin, summary] = await Promise.all([sitemapOrigin(), sitemapSummary()]);
    const staticParts = summary.paths.length <= SITEMAP_CHUNK_SIZE
      ? ['/sitemaps/static.xml']
      : Array.from({ length: Math.ceil(summary.paths.length / SITEMAP_CHUNK_SIZE) }, (_, page) => `/sitemaps/static-${page}.xml`);
    const parts = [...staticParts, ...sitemapKinds.flatMap(kind => Array.from({ length: Math.ceil(summary.counts[kind] / SITEMAP_CHUNK_SIZE) }, (_, page) => `/sitemaps/${kind}-${page}.xml`))];
    return new Response(sitemapIndexXml(origin, parts), { headers: xmlHeaders });
  } catch {
    return new Response('Sitemap is unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
