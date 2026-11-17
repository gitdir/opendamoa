import { sitemapEntries, sitemapIndexXml, sitemapKinds, sitemapOrigin, sitemapSummary, sitemapXml, SITEMAP_CHUNK_SIZE, xmlHeaders, type SitemapEntry } from '../../lib/sitemap';

export async function GET() {
  try {
    const [origin, summary] = await Promise.all([sitemapOrigin(), sitemapSummary()]);
    const total = summary.paths.length + sitemapKinds.reduce((sum, kind) => sum + summary.counts[kind], 0);
    if (total > 50000) {
      const parts = ['/sitemaps/static.xml', ...sitemapKinds.flatMap(kind => Array.from({ length: Math.ceil(summary.counts[kind] / SITEMAP_CHUNK_SIZE) }, (_, page) => `/sitemaps/${kind}-${page}.xml`))];
      return new Response(sitemapIndexXml(origin, parts), { headers: xmlHeaders });
    }
    const entries: SitemapEntry[] = summary.paths.map(path => ({ path }));
    for (const kind of sitemapKinds) for (let offset = 0; offset < summary.counts[kind]; offset += SITEMAP_CHUNK_SIZE) entries.push(...await sitemapEntries(kind, offset, Math.min(SITEMAP_CHUNK_SIZE, summary.counts[kind] - offset)));
    return new Response(sitemapXml(origin, entries), { headers: xmlHeaders });
  } catch {
    return new Response('Sitemap is unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
