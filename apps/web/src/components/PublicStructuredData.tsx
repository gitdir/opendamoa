import { fallbackSiteSettings, type PublicSiteSettings } from '../lib/siteSettings';

const siteUrl = 'https://opendamoa.com';

function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export function HomeStructuredData({ settings }: { settings: PublicSiteSettings }) {
  const address = settings.businessAddress?.trim();
  const contact = settings.businessContact?.trim();
  const telephone = contact && /^\+?[\d(). -]+$/.test(contact) && /\d{7,}/.test(contact.replace(/\D/g, '')) ? contact : undefined;
  const email = settings.businessEmail?.trim();
  const description = settings.description?.trim() || fallbackSiteSettings.description;
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: '오픈다모아',
        url: `${siteUrl}/`, logo: `${siteUrl}/opendamoa-logo.png`, description,
        // 푸터의 공개 주소는 필드 분리 없이 등록된 원문 그대로 사용한다.
        ...(address ? { address: { '@type': 'PostalAddress', streetAddress: address } } : {}),
        ...(email || telephone ? { contactPoint: {
          '@type': 'ContactPoint', contactType: 'customer support', email: email || undefined, telephone: telephone || undefined,
        } } : {}),
      },
      {
        '@type': 'WebSite', '@id': `${siteUrl}/#website`, name: '오픈다모아', url: `${siteUrl}/`,
        description, inLanguage: 'ko', publisher: { '@id': `${siteUrl}/#organization` },
      },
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
