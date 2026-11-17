import Script from 'next/script';
import type { SiteSnippet } from '../lib/siteSettings';

export function PublicSiteSnippets({ placement, snippets }: { placement: 'head' | 'body-start' | 'body-end'; snippets: SiteSnippet[] }) {
  return <>{snippets.map((snippet, index) => snippet.kind === 'noscript'
    ? <noscript key={`${placement}-${index}`} dangerouslySetInnerHTML={{ __html: snippet.html }} />
    : <Script key={`${placement}-${index}`} id={`public-${placement}-${snippet.id}-${index}`} src={snippet.src} type={snippet.type} async={snippet.async} defer={snippet.defer} strategy="afterInteractive" dangerouslySetInnerHTML={snippet.code ? { __html: snippet.code } : undefined} />)}</>;
}
