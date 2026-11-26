import type { ReactNode } from 'react';
import { SiteDocument } from '../../components/SiteDocument';
import './minihome.css';

export default function MiniHomeLayout({ children }: { children: ReactNode }) {
  return <SiteDocument>{children}</SiteDocument>;
}
