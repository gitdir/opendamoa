import type { Metadata } from 'next';
import { PortfolioListing } from './PortfolioListing';
export const metadata:Metadata={title:'포트폴리오',description:'오픈다모아 간판업체들의 다양한 시공 포트폴리오를 확인해보세요.',alternates:{canonical:'/signs/portfolio'}};
export default function SignPortfolioPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) { return <PortfolioListing searchParams={searchParams} category="signs"/>; }
