import { websiteHref } from '../lib/businessApi';

function linkKind(host: string) {
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (is('facebook.com') || is('fb.com')) return { label: '페이스북', mark: 'f' };
  if (is('instagram.com')) return { label: '인스타그램', mark: '◎' };
  if (is('youtube.com') || is('youtu.be')) return { label: '유튜브', mark: '▶' };
  if (is('naver.com')) return { label: host.startsWith('blog.') ? '네이버 블로그' : '네이버', mark: 'N' };
  if (is('tistory.com')) return { label: '티스토리 블로그', mark: 'T' };
  return { label: '웹사이트', mark: '' };
}

export function BusinessExternalLinks({ links, businessName }: { links: string[]; businessName: string }) {
  const safe = links.map(value => {
    const href = websiteHref(value);
    if (!href) return null;
    const url = new URL(href);
    return url.username || url.password ? null : { href, ...linkKind(url.hostname.toLowerCase()) };
  }).filter((value): value is { href: string; label: string; mark: string } => value !== null);
  if (!safe.length) return <span className="business-detail-muted">등록된 외부 링크가 없습니다.</span>;
  return <div className="business-detail-links">{safe.map(link => <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`${businessName} ${link.label} 열기`} title={link.label} className="business-detail-external">{link.mark ? <span aria-hidden="true">{link.mark}</span> : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>}</a>)}</div>;
}
