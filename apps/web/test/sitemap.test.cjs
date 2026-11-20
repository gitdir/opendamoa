const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(file, dependencies) {
  const source = readFileSync(resolve(__dirname, '../src', file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  runInNewContext(code, { module, exports: module.exports, require: name => dependencies[name], process, URL, Response, AbortSignal, fetch });
  return module.exports;
}

test('sitemap URLs always use the production host and reject external or query URLs', async () => {
  const sitemap = load('lib/sitemap.ts', { './siteSettings': { getSiteSettings: async () => ({ allowIndexing: true, canonicalUrl: 'https://temporary.hostingersite.com' }) } });
  const origin = await sitemap.sitemapOrigin();
  assert.equal(origin, 'https://opendamoa.com');
  const xml = sitemap.sitemapXml(origin, [{ path: '/business/AbC123Def456' }, { path: '/business/AbC123Def456', lastmod: '2026-11-21T10:00:00.000Z' }]);
  assert.equal((xml.match(/<url>/g) ?? []).length, 1);
  assert.match(xml, /<loc>https:\/\/opendamoa\.com\/business\/AbC123Def456<\/loc>/);
  assert.match(xml, /<lastmod>2026-11-21T10:00:00\.000Z<\/lastmod>/);
  assert.doesNotMatch(xml, /<changefreq>|<priority>/);
  assert.doesNotMatch(sitemap.sitemapXml(origin, [{ path: '/pages/websites' }]), /<lastmod>/);
  assert.throws(() => sitemap.sitemapXml(origin, [{ path: '//other.example/path' }]));
  assert.throws(() => sitemap.sitemapXml(origin, [{ path: '/search?q=test' }]));
});

test('root sitemap is always an index and child pages obey chunk boundaries', async () => {
  const summary = { paths: ['/', '/pages/toss-pos'], counts: { business: 10001, portfolio: 1, post: 0, page: 1 } };
  const sitemap = {
    sitemapOrigin: async () => 'https://opendamoa.com', sitemapSummary: async () => summary,
    sitemapKinds: ['business', 'portfolio', 'post', 'page'], SITEMAP_CHUNK_SIZE: 10000,
    sitemapIndexXml: (origin, paths) => `<?xml version="1.0"?><sitemapindex>${paths.map(path => `<loc>${origin}${path}</loc>`).join('')}</sitemapindex>`,
    sitemapEntries: async (_kind, offset) => [{ path: `/business/${offset}` }],
    sitemapXml: (origin, entries) => `<?xml version="1.0"?><urlset>${entries.map(entry => `<loc>${origin}${entry.path}</loc>`).join('')}</urlset>`,
    xmlHeaders: { 'Content-Type': 'application/xml; charset=utf-8' },
  };
  const root = load('app/sitemap.xml/route.ts', { '../../lib/sitemap': sitemap });
  const response = await root.GET();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/xml/);
  const body = await response.text();
  assert.match(body, /sitemapindex/);
  assert.match(body, /\/sitemaps\/business-1\.xml/);
  assert.match(body, /\/sitemaps\/page-0\.xml/);
  assert.doesNotMatch(body, /\/sitemaps\/post-0\.xml/);

  const child = load('app/sitemaps/[segment]/route.ts', { '../../../lib/sitemap': sitemap });
  for (const segment of ['static.xml', 'business-0.xml', 'business-1.xml', 'portfolio-0.xml', 'page-0.xml']) {
    const result = await child.GET(new Request(`https://opendamoa.com/sitemaps/${segment}`), { params: Promise.resolve({ segment }) });
    assert.equal(result.status, 200, segment);
    assert.match(result.headers.get('content-type'), /application\/xml/);
    assert.match(await result.text(), /<\?xml version="1\.0"\?>/);
  }
  assert.equal((await child.GET(new Request('https://opendamoa.com/sitemaps/business-2.xml'), { params: Promise.resolve({ segment: 'business-2.xml' }) })).status, 404);
  assert.equal((await child.GET(new Request('https://opendamoa.com/sitemaps/post-0.xml'), { params: Promise.resolve({ segment: 'post-0.xml' }) })).status, 404);

  summary.paths = Array.from({ length: 10001 }, (_, index) => `/categories/category-${index}`);
  const splitIndex = await root.GET();
  assert.match(await splitIndex.text(), /\/sitemaps\/static-1\.xml/);
  const secondStatic = await child.GET(new Request('https://opendamoa.com/sitemaps/static-1.xml'), { params: Promise.resolve({ segment: 'static-1.xml' }) });
  assert.equal(secondStatic.status, 200);
  assert.match(await secondStatic.text(), /category-10000/);
  assert.equal((await child.GET(new Request('https://opendamoa.com/sitemaps/static-2.xml'), { params: Promise.resolve({ segment: 'static-2.xml' }) })).status, 404);
});

test('robots advertises the canonical sitemap without blocking public paths', async () => {
  const robots = load('app/robots.ts', { '../lib/sitemap': { sitemapOrigin: async () => 'https://opendamoa.com' } });
  const result = await robots.default();
  assert.equal(result.sitemap, 'https://opendamoa.com/sitemap.xml');
  assert.equal(result.rules.allow, '/');
  assert.ok(!result.rules.disallow.includes('/signs'));
  assert.ok(!result.rules.disallow.includes('/boards'));
});
