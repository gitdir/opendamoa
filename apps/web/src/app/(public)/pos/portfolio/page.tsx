import type { Metadata } from 'next';
import { PortfolioListing } from '../../signs/portfolio/PortfolioListing';
export const metadata:Metadata={title:'포트폴리오',description:'POS · 키오스크 업체들의 포트폴리오를 확인해보세요.',alternates:{canonical:'/pos/portfolio'}};
export default function PosPortfolioPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) { return <PortfolioListing searchParams={searchParams} category="pos"/>; }
