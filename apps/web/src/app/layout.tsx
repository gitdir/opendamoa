import type { ReactNode } from 'react';
import './globals.css';
import './skeleton.css';
export const metadata = { title: '오픈다모아', description: '매장 오픈에 필요한 업체를 한곳에서' };
export default function RootLayout({ children }: { children: ReactNode }) { return <html lang="ko"><body className="site-body">{children}</body></html>; }
