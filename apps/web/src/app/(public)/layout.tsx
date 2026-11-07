import { Suspense, type ReactNode } from 'react';
import { Header } from '../../components/Header';
import { Footer } from '../../components/Footer';
import { Container } from '../../components/Container';
import { PageViewTracker } from '../../components/PageViewTracker';
import { SignSecondaryNav } from '../../components/SignSecondaryNav';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <><Suspense fallback={null}><PageViewTracker /></Suspense><Header /><SignSecondaryNav /><Container className="site-main">{children}</Container><Footer /></>;
}
