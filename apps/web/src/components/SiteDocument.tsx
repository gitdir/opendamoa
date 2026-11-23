import type { ReactNode } from 'react';
import '../app/globals.css';
import '../app/skeleton.css';

export const defaultSiteMetadata = { title: '오픈다모아', description: '매장 오픈에 필요한 업체를 한곳에서' };

export function SiteDocument({ children }: { children: ReactNode }) {
  return <html lang="ko"><body className="site-body">{children}</body></html>;
}
