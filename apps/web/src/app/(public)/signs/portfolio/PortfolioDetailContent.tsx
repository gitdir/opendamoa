import Link from 'next/link';
import { cookies } from 'next/headers';
import { BusinessDescription } from '../../../../components/BusinessDescription';
import { BusinessDetailCarousel } from '../../../../components/BusinessDetailCarousel';
import { BusinessPhoneLink } from '../../../../components/BusinessPhoneLink';
import { Pagination } from '../../../../components/Pagination';
import { PortfolioThumbnailGallery, type PortfolioThumbnail } from '../../../../components/PortfolioThumbnailGallery';
import { getPublicApi, phoneHref, safeImageUrl, type ApiBusiness } from '../../../../lib/businessApi';

export type PortfolioDetailData = {
  publicCode:string; title:string; description:string|null;
  businessCode:string; businessName:string; companyImageUrl:string|null;
  customerName:string|null; customerIndustry:string|null; constructionRegion:string|null; styleTags:string[];
  images:Array<{url:string;altText:string}>;
};
type PortfolioCard={publicCode:string;title:string;businessName:string;styleTags:string[];imageUrl:string|null;companyImageUrl:string|null};
type PortfolioPage={items:PortfolioCard[];pagination:{page:number;totalPages:number}};

async function editablePortfolio(item:PortfolioDetailData):Promise<number|null> {
  const cookie=(await cookies()).getAll().map(entry=>`${entry.name}=${entry.value}`).join('; ');
  if(!cookie)return null;
  try {
    // 업체별 목록은 기존 계정 가드와 business_managers 권한을 모두 통과한 경우에만 반환된다.
    const api=process.env.API_URL??'http://localhost:3001';
    const response=await fetch(`${api}/partner/businesses/${encodeURIComponent(item.businessCode)}/portfolios`,{headers:{Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!response.ok)return null;
    const portfolios=await response.json() as Array<{idx:number;publicCode:string|null}>;
    return portfolios.find(portfolio=>portfolio.publicCode===item.publicCode)?.idx??null;
  } catch { return null; }
}

export async function PortfolioDetailContent({item,category,listPage=1}:{item:PortfolioDetailData;category:'signs'|'pos';listPage?:number}) {
  const images=item.images.filter(image=>safeImageUrl(image.url)).map(image=>({url:safeImageUrl(image.url)!,altText:image.altText||item.title}));
  const [owner,editIdx,portfolioList,relatedPortfolios]=await Promise.all([
    getPublicApi<ApiBusiness>(`/businesses/${encodeURIComponent(item.businessCode)}`).catch(()=>null),
    editablePortfolio(item),
    getPublicApi<PortfolioPage>(`/portfolios?category=${category}&page=${listPage}`).catch(()=>null),
    getPublicApi<PortfolioThumbnail[]>(`/portfolios/${encodeURIComponent(item.publicCode)}/related?category=${category}`).catch(()=>[]),
  ]);
  const phone=owner?.contact?.phone;
  const businessHref=`/business/${encodeURIComponent(item.businessCode)}`;
  const hasFacts=Boolean(item.customerName||item.customerIndustry||item.constructionRegion||item.styleTags.length);

  return <main className="business-detail portfolio-detail-page">
    <div className="business-detail-heading"><h1>포트폴리오</h1><div className="business-detail-utility">{editIdx!==null&&<Link href={`/mypage?tab=portfolio&action=edit&business=${encodeURIComponent(item.businessCode)}&portfolio=${editIdx}`}>수정</Link>}<Link href={`/${category}/portfolio`}>목록</Link>{editIdx!==null&&<Link href={`/mypage?tab=portfolio&action=create&business=${encodeURIComponent(item.businessCode)}`}>포트폴리오 등록</Link>}</div></div>
    <article className="business-detail-card"><div className="business-detail-top">
      <BusinessDetailCarousel images={images} businessName={item.title} />
      <div className="business-detail-summary">
        <h2 className="portfolio-detail-title">{item.title}</h2>
        <Link className="portfolio-detail-owner" href={businessHref} aria-label={`${item.businessName} 업체 상세보기`}>
          <span className="portfolio-company-icon">{safeImageUrl(item.companyImageUrl)?<img src={safeImageUrl(item.companyImageUrl)!} alt="" />:item.businessName.slice(0,1)}</span>
          <span>{item.businessName}</span>
        </Link>
        {item.description?.trim()&&<BusinessDescription description={item.description} />}
        {hasFacts&&<dl className="business-detail-facts">
          {item.customerName&&<div className="business-detail-fact"><dt>포트폴리오 대상 업체명</dt><dd>{item.customerName}</dd></div>}
          {item.customerIndustry&&<div className="business-detail-fact"><dt>업종</dt><dd>{item.customerIndustry}</dd></div>}
          {item.constructionRegion&&<div className="business-detail-fact"><dt>시공지역</dt><dd>{item.constructionRegion}</dd></div>}
          {item.styleTags.length>0&&<div className="business-detail-fact"><dt>제작스타일</dt><dd><div className="business-detail-chips">{item.styleTags.map(style=><span key={style}>{style}</span>)}</div></dd></div>}
        </dl>}
        <div className="business-detail-actions">
          {phone&&phoneHref(phone)&&<BusinessPhoneLink code={item.businessCode} phone={phone} source="portfolio_detail" className="business-detail-phone"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3h4l2 5-2.5 2c1.2 2.5 3 4.3 5.5 5.5l2-2.5 5 2v4a2 2 0 0 1-2 2C10.2 21 3 13.8 3 5a2 2 0 0 1 2-2Z" /></svg>전화문의</BusinessPhoneLink>}
          <Link className="business-detail-portfolio-link" href={businessHref}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="15" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m4 18 5-5 3 3 3-4 5 6" /></svg>등록업체 상세보기</Link>
        </div>
      </div>
    </div></article>
    <PortfolioThumbnailGallery heading={`${item.businessName}의 다른 포트폴리오`} category={category} items={relatedPortfolios} />
    <section className="business-detail-list portfolio-detail-list" aria-label="포트폴리오 목록">
      <h2 className="business-section-title">포트폴리오 목록</h2>
      {!portfolioList?<p className="results-empty" role="status">포트폴리오 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>:portfolioList.items.length?<><div className="portfolio-card-grid">{portfolioList.items.map(portfolio=><Link key={portfolio.publicCode} href={`/${category}/portfolio/${encodeURIComponent(portfolio.publicCode)}`} aria-current={portfolio.publicCode===item.publicCode?'page':undefined} className={`portfolio-card${portfolio.publicCode===item.publicCode?' is-current-portfolio':''}`}><div className="portfolio-card-image">{safeImageUrl(portfolio.imageUrl)?<img src={safeImageUrl(portfolio.imageUrl)!} alt={portfolio.title} />:<span role="img" aria-label="대표 이미지 준비 중">이미지 준비 중</span>}{portfolio.publicCode===item.publicCode&&<span className="portfolio-current-badge">✓ 현재 포트폴리오</span>}</div><div className="portfolio-card-body"><h2>{portfolio.title}</h2>{portfolio.styleTags.length>0&&<div className="portfolio-card-styles">{portfolio.styleTags.map(style=><span className="portfolio-card-badge" key={style}>{style}</span>)}</div>}<div className="portfolio-card-meta"><span className="portfolio-company-icon">{safeImageUrl(portfolio.companyImageUrl)?<img src={safeImageUrl(portfolio.companyImageUrl)!} alt="" />:portfolio.businessName.slice(0,1)}</span><span className="portfolio-company-name">{portfolio.businessName}</span></div></div></Link>)}</div><Pagination pathname={`/${category}/portfolio/${encodeURIComponent(item.publicCode)}`} query={{}} page={portfolioList.pagination.page} totalPages={portfolioList.pagination.totalPages} ariaLabel="포트폴리오 목록 페이지" /></>:<p className="results-empty">표시할 포트폴리오가 없습니다.</p>}
    </section>
  </main>;
}
