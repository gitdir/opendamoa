import { notFound } from 'next/navigation';
import { BusinessDetailTracker } from '../../../../components/BusinessDetailTracker';
import { BusinessDescription } from '../../../../components/BusinessDescription';
import { BusinessDetailUtility } from '../../../../components/BusinessDetailUtility';
import { BusinessImage } from '../../../../components/BusinessImage';
import { BusinessPhoneLink } from '../../../../components/BusinessPhoneLink';
import { KakaoBusinessMap } from '../../../../components/KakaoBusinessMap';
import { getPublicApi, phoneHref, PublicApiError, safeImageUrl, websiteHref, type ApiBusiness, type ApiPortfolio } from '../../../../lib/businessApi';

export default async function BusinessDetailPage({ params }: { params: Promise<{ business_code: string }> }) {
  const { business_code: code } = await params;
  if (!/^[A-Za-z0-9]{12}$/.test(code)) notFound();
  let business: ApiBusiness;
  try { business = await getPublicApi<ApiBusiness>(`/businesses/${code}`); }
  catch (error) {
    if (error instanceof PublicApiError && error.status === 404) notFound();
    return <main className="site-notice"><h1>업체 정보</h1><p role="status">업체 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p></main>;
  }
  let portfolios: ApiPortfolio[] = [];
  let portfolioError = false;
  try { portfolios = await getPublicApi<ApiPortfolio[]>(`/businesses/${code}/portfolios`); }
  catch { portfolioError = true; }
  const images = (business.images ?? []).filter(image => safeImageUrl(image.url));
  const representative = safeImageUrl(business.representativeImage?.url) ?? safeImageUrl(images[0]?.url);
  const gallery = images.filter(image => image.url !== representative);
  const website = websiteHref(business.contact?.websiteUrl);
  const phone = business.contact?.phone;
  const address = [business.location.address, business.location.addressDetail].filter(Boolean).join(' ');
  return <main className="business-detail">
    <BusinessDetailTracker code={code} />
    <div className="business-detail-heading"><h1>{business.legacySign ? '간판집' : '업체 정보'}</h1><BusinessDetailUtility businessCode={code} businessName={business.name} /></div>
    <article className="business-detail-card">
      <div className="business-detail-top">
        <BusinessImage key={representative ?? 'empty'} url={representative} alt={business.representativeImage?.altText ?? business.name} className="business-detail-image" eager />
        <div className="business-detail-summary">
          <div className="business-detail-business-heading">{representative && <BusinessImage url={representative} alt={business.name} className="business-detail-avatar" />}<h2>{business.name}</h2></div>
          <BusinessDescription description={business.description} />
          <dl className="business-detail-facts">
            <div className="business-detail-fact"><dt>시공가능지역</dt><dd className="business-detail-muted">등록된 시공가능지역 정보가 없습니다.</dd></div>
            <div className="business-detail-fact"><dt>제작간판</dt><dd>{business.services.length ? <div className="business-detail-chips">{business.services.map(service => <span key={service}>{service}</span>)}</div> : <span className="business-detail-muted">등록된 제작종류가 없습니다.</span>}</dd></div>
            <div className="business-detail-fact"><dt>업체주소</dt><dd>{address || <span className="business-detail-muted">등록된 주소가 없습니다.</span>}{business.location.postcode && <span className="business-detail-postcode">우편번호 {business.location.postcode}</span>}</dd></div>
            <div className="business-detail-fact"><dt>SNS</dt><dd>{website ? <a href={website} target="_blank" rel="noopener noreferrer" aria-label={`${business.name} 웹사이트 열기`} title="웹사이트" className="business-detail-external"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg></a> : <span className="business-detail-muted">등록된 외부 링크가 없습니다.</span>}</dd></div>
          </dl>
          <div className="business-detail-actions">
            {phone && phoneHref(phone) ? <BusinessPhoneLink code={code} phone={phone} className="business-detail-phone"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3h4l2 5-2.5 2c1.2 2.5 3 4.3 5.5 5.5l2-2.5 5 2v4a2 2 0 0 1-2 2C10.2 21 3 13.8 3 5a2 2 0 0 1 2-2Z" /></svg>전화문의</BusinessPhoneLink> : <span className="business-detail-action-disabled">전화번호 정보가 없습니다.</span>}
            <a href="#business-portfolios" className="business-detail-portfolio-link"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="15" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m4 18 5-5 3 3 3-4 5 6" /></svg>시공후기 모아보기</a>
          </div>
        </div>
      </div>
      {gallery.length > 0 && <section className="business-detail-extra-images"><h3>업체 사진</h3><div className="business-detail-gallery">{gallery.map(image => <BusinessImage key={image.url} url={safeImageUrl(image.url)} alt={image.altText || business.name} className="business-gallery-image" />)}</div></section>}
    </article>
    <section className="business-detail-section business-detail-location"><h2><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s7-6.1 7-12a7 7 0 0 0-14 0c0 5.9 7 12 7 12Z" /><circle cx="12" cy="9" r="2.3" /></svg>업체 위치</h2>{address ? <><p className="business-detail-address">{address}</p><KakaoBusinessMap name={business.name} address={business.location.address} latitude={business.location.latitude} longitude={business.location.longitude} /></> : <p className="business-detail-muted">등록된 주소가 없습니다.</p>}</section>
    <section id="business-portfolios" className="business-detail-section business-detail-portfolios"><h2>시공후기</h2>{portfolioError ? <p className="business-detail-muted" role="status">시공후기를 불러오지 못했습니다.</p> : portfolios.length ? <div className="business-portfolio-list">{portfolios.map((portfolio, index) => <article className="business-portfolio" key={`${portfolio.title}-${index}`}><h3>{portfolio.title}</h3>{portfolio.description && <p>{portfolio.description}</p>}{portfolio.images.length > 0 && <div className="business-detail-gallery">{portfolio.images.map(image => <BusinessImage key={image.url} url={safeImageUrl(image.url)} alt={image.altText || portfolio.title} className="business-gallery-image" />)}</div>}</article>)}</div> : <p className="business-detail-muted">공개된 시공후기가 없습니다.</p>}</section>
  </main>;
}
