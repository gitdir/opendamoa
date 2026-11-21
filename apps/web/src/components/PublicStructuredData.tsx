const siteUrl = 'https://opendamoa.com';

function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export function HomeStructuredData() {
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: '오픈다모아', url: `${siteUrl}/`, logo: `${siteUrl}/opendamoa-logo.png` },
      { '@type': 'WebSite', '@id': `${siteUrl}/#website`, name: '오픈다모아', url: `${siteUrl}/`, publisher: { '@id': `${siteUrl}/#organization` } },
    ],
  }} />;
}

export function BreadcrumbStructuredData({ items }: { items: Array<{ name: string; path: string }> }) {
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: `${siteUrl}${item.path}` })),
  }} />;
}
