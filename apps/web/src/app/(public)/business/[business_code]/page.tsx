import { notFound } from 'next/navigation';
import { categoryHref } from '../../../../config/publicNavigation';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BusinessGridSkeleton } from '../../../../components/PublicSkeletons';
import { PublicLoadingOverlay } from '../../../../components/PublicLoadingOverlay';
import { BusinessDetailTracker } from '../../../../components/BusinessDetailTracker';
import { BusinessDescription } from '../../../../components/BusinessDescription';
import { BusinessDetailUtility } from '../../../../components/BusinessDetailUtility';
import { BusinessImage } from '../../../../components/BusinessImage';
import { BusinessPhoneLink } from '../../../../components/BusinessPhoneLink';
import { KakaoBusinessMap } from '../../../../components/KakaoBusinessMap';
import { BusinessExternalLinks } from '../../../../components/BusinessExternalLinks';
import { BusinessDetailList } from '../../../../components/BusinessDetailList';
import { BusinessDetailCarousel } from '../../../../components/BusinessDetailCarousel';
import { PortfolioThumbnailGallery, type PortfolioThumbnail } from '../../../../components/PortfolioThumbnailGallery';
import { BreadcrumbStructuredData } from '../../../../components/PublicStructuredData';
import { businessListContext } from '../../../../lib/businessListContext';
import { categoryKind, getPublicApi, phoneHref, PublicApiError, safeImageUrl, type ApiBusiness, type BusinessPage } from '../../../../lib/businessApi';
export async function generateMetadata({ params }: { params: Promise<{ business_code: string }> }): Promise<Metadata> {
  const { business_code: code } = await params;
  if (!/^[A-Za-z0-9]{12}$/.test(code)) return { robots: { index: false } };
  try {
    const business = await getPublicApi<ApiBusiness>(`/businesses/${code}`);
    const summary = business.description?.replace(/\s+/g, ' ').trim().slice(0, 155);
    return { title: `${business.name} | 업체 정보`, description: summary || `${business.name}의 서비스와 시공 지역, 포트폴리오를 확인하세요.`, alternates: { canonical: `/business/${code}` } };
  } catch {
    return { robots: { index: false } };
  }
}


export default async function BusinessDetailPage({ params, searchParams }: { params: Promise<{ business_code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { business_code: code } = await params;
  const listContext = businessListContext(await searchParams);
  if (!/^[A-Za-z0-9]{12}$/.test(code)) notFound();
  let business: ApiBusiness;
  try { business = await getPublicApi<ApiBusiness>(`/businesses/${code}`); }
  catch (error) {
    if (error instanceof PublicApiError && error.status === 404) notFound();
    return <main className="site-notice"><h1>업체 정보</h1><p role="status">업체 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p></main>;
  }
  const businessCategory = business.legacySign ? 'signs' : categoryKind(business.categories);
  const rootCategory = business.categories.find(category => category.parentIdx === null);
  const categoryCrumb = businessCategory === 'signs' ? { name: '간판업체', path: '/signs' }
    : businessCategory === 'pos' ? { name: 'POS · 키오스크', path: '/pos' }
      : rootCategory ? { name: rootCategory.name, path: categoryHref(rootCategory.code) } : null;
  const portfolioCategory = businessCategory === 'signs' || businessCategory === 'pos' ? businessCategory : null;
  const listData = getPublicApi<BusinessPage>(listContext.apiPath).catch(() => null);
  const portfolios = portfolioCategory ? await getPublicApi<PortfolioThumbnail[]>(`/portfolios/business/${code}/gallery?category=${portfolioCategory}`).catch(() => []) : [];
  const images = (business.images ?? []).filter(image => safeImageUrl(image.url));
  const representative = safeImageUrl(business.representativeImage?.url) ?? safeImageUrl(images[0]?.url);
  const orderedImages = [business.representativeImage, ...images].filter((image): image is NonNullable<typeof image> => Boolean(image && safeImageUrl(image.url)));
  const gallery = [...new Map(orderedImages.map(image => [image.url, { url: image.url, altText: image.altText }])).values()].slice(0, 5);
  const links = business.contact?.links ?? (business.contact?.websiteUrl ? [business.contact.websiteUrl] : []);
  const phone = business.contact?.phone;
  const address = [business.location.address, business.location.addressDetail].filter(Boolean).join(' ');
  return <main className="business-detail">
    {categoryCrumb && <BreadcrumbStructuredData items={[{ name: '홈', path: '/' }, categoryCrumb, { name: business.name, path: `/business/${code}` }]} />}
    <BusinessDetailTracker code={code} />
    <div className="business-detail-heading business-detail-heading-actions"><h1>{business.legacySign ? '간판집' : '업체 정보'}</h1><BusinessDetailUtility businessCode={code} businessName={business.name} listHref={businessCategory === 'pos' ? '/pos' : '/signs'} miniHomeCode={business.miniHomeCode} /></div>
    <article className="business-detail-card">
      <div className="business-detail-top">
        <BusinessDetailCarousel images={gallery} businessName={business.name} />
        <div className="business-detail-summary">
          <div className="business-detail-business-heading">{representative && <BusinessImage url={representative} alt={business.name} className="business-detail-avatar" noImageFallback />}<h2>{business.name}</h2></div>
          <BusinessDescription description={business.description} />
          <dl className="business-detail-facts">
            <div className="business-detail-fact"><dt>서비스지역</dt><dd>{business.serviceRegions?.length ? <div className="business-detail-chips">{business.serviceRegions.map(region => <span key={region}>{region}</span>)}</div> : <span className="business-detail-muted">등록된 서비스지역 정보가 없습니다.</span>}</dd></div>
            {business.services.length > 0 && <div className="business-detail-fact"><dt>제작간판</dt><dd><div className="business-detail-chips">{business.services.map(service => <span key={service}>{service}</span>)}</div></dd></div>}
            <div className="business-detail-fact"><dt>업체주소</dt><dd>{address || <span className="business-detail-muted">등록된 주소가 없습니다.</span>}{business.location.postcode && <span className="business-detail-postcode">우편번호 {business.location.postcode}</span>}</dd></div>
            <div className="business-detail-fact"><dt>링크</dt><dd><BusinessExternalLinks links={links} businessName={business.name} /></dd></div>
          </dl>
          <div className="business-detail-actions">
            {phone && phoneHref(phone) ? <BusinessPhoneLink code={code} phone={phone} source="business_detail" className="business-detail-phone"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3h4l2 5-2.5 2c1.2 2.5 3 4.3 5.5 5.5l2-2.5 5 2v4a2 2 0 0 1-2 2C10.2 21 3 13.8 3 5a2 2 0 0 1 2-2Z" /></svg>전화문의</BusinessPhoneLink> : <span className="business-detail-action-disabled">전화번호 정보가 없습니다.</span>}
            {portfolios.length > 0 && <a href="#business-portfolios" className="business-detail-portfolio-link"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="15" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m4 18 5-5 3 3 3-4 5 6" /></svg>포트폴리오 모아보기</a>}
          </div>
        </div>
      </div>
    </article>
    <section className="business-detail-section business-detail-location"><h2><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s7-6.1 7-12a7 7 0 0 0-14 0c0 5.9 7 12 7 12Z" /><circle cx="12" cy="9" r="2.3" /></svg>업체 위치</h2>{address ? <><p className="business-detail-address">{address}</p><KakaoBusinessMap name={business.name} address={business.location.address} latitude={business.location.latitude} longitude={business.location.longitude} /></> : <p className="business-detail-muted">등록된 주소가 없습니다.</p>}</section>
    {portfolioCategory && <PortfolioThumbnailGallery id="business-portfolios" heading={`${business.name} 포트폴리오`} category={portfolioCategory} items={portfolios} />}
    <Suspense fallback={<><section className="business-detail-list" aria-label="업체 목록">
      <h2 className="business-section-title">업체 목록</h2><BusinessGridSkeleton />
    </section><PublicLoadingOverlay /></>}>
      <RelatedBusinesses code={code} context={listContext} data={listData} />
    </Suspense>
  </main>;
}

async function RelatedBusinesses({ code, context, data }: {
  code: string; context: ReturnType<typeof businessListContext>; data: Promise<BusinessPage | null>;
}) {
  return <BusinessDetailList currentBusinessCode={code} initialContext={context} initialData={await data} />;
}
