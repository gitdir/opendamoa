import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { defaultSiteMetadata, SiteDocument } from '../../components/SiteDocument';
import './admin.css';

export const metadata: Metadata = { ...defaultSiteMetadata, robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <SiteDocument><div className="admin-root">{children}</div></SiteDocument>;
}
