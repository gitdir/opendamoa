import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicApi, PublicApiError } from '../../../../../lib/businessApi';
import { PortfolioDetailContent, type PortfolioDetailData } from '../../../signs/portfolio/PortfolioDetailContent';
import '../../../signs/portfolio/portfolio.css';

async function getDetail(code:string) {
  try { return await getPublicApi<PortfolioDetailData>(`/portfolios/${encodeURIComponent(code)}?category=pos`); }
  catch(error) { if(error instanceof PublicApiError&&error.status===404)notFound(); throw error; }
}

export async function generateMetadata({params}:{params:Promise<{code:string}>}):Promise<Metadata> {
  const {code}=await params;
  try {
    const item=await getDetail(code);
    return {title:item.title,description:item.description?.slice(0,160)||`${item.businessName} 포트폴리오`,alternates:{canonical:`/pos/portfolio/${code}`}};
  } catch { return {title:'포트폴리오',robots:{index:false,follow:false}}; }
}

export default async function PortfolioDetailPage({params,searchParams}:{params:Promise<{code:string}>;searchParams:Promise<{page?:string}>}) {
  const {code}=await params;
  const pageInput=(await searchParams).page;
  const listPage=pageInput&&/^[1-9]\d*$/.test(pageInput)&&Number(pageInput)<=100000?Number(pageInput):1;
  const item=await getDetail(code);
  return <PortfolioDetailContent item={item} category="pos" listPage={listPage} />;
}
