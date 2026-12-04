import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Skeleton, SkeletonRegion } from '../../../../components/Skeleton';
import { BusinessSearchSkeleton } from '../../../../components/PublicSkeletons';
import { PublicLoadingOverlay } from '../../../../components/PublicLoadingOverlay';
import { Pagination } from '../../../../components/Pagination';
import { getPublicApi, safeImageUrl } from '../../../../lib/businessApi';
import { PortfolioFilterForm, type PortfolioRegion, type PortfolioStyleOption } from './PortfolioFilterForm';
import './portfolio.css';

type Query=Record<string,string|string[]|undefined>;
type Card={publicCode:string;title:string;businessCode:string;businessName:string;styleTags:string[];imageUrl:string|null;companyImageUrl:string|null};
type Result={items:Card[];pagination:{page:number;total:number;totalPages:number}};
type Options={regions:PortfolioRegion[];concepts:PortfolioStyleOption[]};

type Category = 'signs' | 'pos';
const intro = (category: Category) => category === 'signs'
  ? '오픈다모아 간판업체들의 다양한 시공 포트폴리오를 확인해보세요.' : 'POS · 키오스크 업체들의 포트폴리오를 확인해보세요.';

export async function PortfolioListing({searchParams,category}:{searchParams:Promise<Query>;category:Category}) {
  const raw=await searchParams;
  const listing = <PortfolioResults raw={raw} category={category} />;
  if (Object.keys(raw).length) return listing;
  return <Suspense fallback={<main className="portfolio-list-page">
    <h1>포트폴리오</h1><p className="portfolio-list-intro">{intro(category)}</p>
    <BusinessSearchSkeleton signs />
    <SkeletonRegion label="포트폴리오 목록을 불러오는 중입니다.">
      <div className="portfolio-card-grid">{Array.from({ length: 6 }, (_, index) => <div className="portfolio-card" key={index}>
        <Skeleton kind="image" className="portfolio-card-image" />
        <div className="portfolio-card-body skeleton-lines"><Skeleton /><Skeleton className="skeleton-short" /></div>
      </div>)}</div>
    </SkeletonRegion>
    <PublicLoadingOverlay />
  </main>}>{listing}</Suspense>;
}

async function PortfolioResults({ raw, category }: { raw: Query; category: Category }) {
  const value=(key:string)=>typeof raw[key]==='string'?(raw[key] as string).trim():'';
  const q=value('q'),region=value('region'),district=value('district');
  const concepts=(Array.isArray(raw.concept)?raw.concept:raw.concept?[raw.concept]:[]).map(item=>item.trim());
  const pageInput=value('page'),page=/^[1-9]\d*$/.test(pageInput)&&Number(pageInput)<=100000?Number(pageInput):1;
  let options:Options|null=null,result:Result|null=null,error=false;
  try { options=await getPublicApi<Options>(`/portfolios/filters?category=${category}`); } catch { error=true; }
  const selected=options?.regions.find(item=>[item.code,item.name,item.displayName,...item.aliases].includes(region));
  const invalid=q.length>100||region.length>100||district.length>100||Boolean(region&&!selected)||Boolean(district&&(!selected||!selected.districts.includes(district)))||concepts.length>(options?.concepts.length??0)||concepts.some(item=>!options?.concepts.some(option=>option.value===item));
  if(!error&&!invalid) {
    const params=new URLSearchParams({page:String(page),category});
    if(q)params.set('q',q);
    if(region)params.set('region',region);
    if(district)params.set('district',district);
    for(const concept of new Set(concepts))params.append('concept',concept);
    try { result=await getPublicApi<Result>(`/portfolios?${params}`); } catch { error=true; }
  }
  const query={...(q?{q}:{}),...(region?{region}:{}),...(district?{district}:{}),...(concepts.length?{concept:[...new Set(concepts)]}:{})};
  if(result&&page>Math.max(1,result.pagination.totalPages)) {
    const params=new URLSearchParams();
    for(const [key,values] of Object.entries(query))for(const entry of Array.isArray(values)?values:[values])params.append(key,entry);
    params.set('page',String(Math.max(1,result.pagination.totalPages)));
    redirect(`/${category}/portfolio?${params}`);
  }
  return <main className="portfolio-list-page">
    <h1>포트폴리오</h1><p className="portfolio-list-intro">{intro(category)}</p>
    {options&&<PortfolioFilterForm category={category} key={`${q}|${region}|${district}|${concepts.join('|')}`} keyword={q} initialRegion={region} initialDistrict={district} selectedConcepts={concepts} regions={options.regions} concepts={options.concepts} />}
    {invalid&&!error?<p className="portfolio-list-empty" role="alert">검색 조건을 확인해 주세요.</p>:error?<p className="portfolio-list-empty" role="status">포트폴리오 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>:result?.items.length?<><div className="portfolio-card-grid">{result.items.map(item=><Link key={item.publicCode} href={`/${category}/portfolio/${encodeURIComponent(item.publicCode)}`} className="portfolio-card"><div className="portfolio-card-image">{safeImageUrl(item.imageUrl)?<img src={safeImageUrl(item.imageUrl)!} alt={item.title} />:<span role="img" aria-label="대표 이미지 준비 중">이미지 준비 중</span>}</div><div className="portfolio-card-body"><h2>{item.title}</h2>{item.styleTags.length>0&&<div className="portfolio-card-styles">{item.styleTags.map(style=><span className="portfolio-card-badge" key={style}>{style}</span>)}</div>}<div className="portfolio-card-meta"><span className="portfolio-company-icon">{safeImageUrl(item.companyImageUrl)?<img src={safeImageUrl(item.companyImageUrl)!} alt="" />:item.businessName.slice(0,1)}</span><span className="portfolio-company-name">{item.businessName}</span></div></div></Link>)}</div><Pagination pathname={`/${category}/portfolio`} query={query} page={result.pagination.page} totalPages={result.pagination.totalPages} ariaLabel="포트폴리오 목록 페이지" /></>:<p className="portfolio-list-empty">조건에 맞는 포트폴리오가 없습니다.</p>}
  </main>;
}
