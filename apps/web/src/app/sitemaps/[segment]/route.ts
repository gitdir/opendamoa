import { sitemapEntries, sitemapKinds, sitemapOrigin, sitemapSummary, sitemapXml, SITEMAP_CHUNK_SIZE, xmlHeaders, type SitemapKind } from '../../../lib/sitemap';

export async function GET(_request: Request, { params }: { params: Promise<{ segment: string }> }) {
  const { segment } = await params;
  try {
    const [origin, summary] = await Promise.all([sitemapOrigin(), sitemapSummary()]);
    if (segment === 'static.xml') return new Response(sitemapXml(origin, summary.paths.map(path => ({ path }))), { headers: xmlHeaders });
    const match = /^(business|portfolio|post)-(0|[1-9]\d*)\.xml$/.exec(segment);
    if (!match) return new Response('Not found', { status: 404 });
    const kind = match[1] as SitemapKind, page = Number(match[2]);
    if (!sitemapKinds.includes(kind) || !Number.isSafeInteger(page) || page * SITEMAP_CHUNK_SIZE >= summary.counts[kind]) return new Response('Not found', { status: 404 });
    const entries = await sitemapEntries(kind, page * SITEMAP_CHUNK_SIZE, SITEMAP_CHUNK_SIZE);
    return new Response(sitemapXml(origin, entries), { headers: xmlHeaders });
  } catch { return new Response('Sitemap is unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
