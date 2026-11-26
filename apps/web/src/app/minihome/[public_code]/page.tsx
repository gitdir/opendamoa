import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BusinessDescription } from '../../../components/BusinessDescription';
import { BusinessExternalLinks } from '../../../components/BusinessExternalLinks';
import { BusinessImage } from '../../../components/BusinessImage';
import { BusinessPhoneLink } from '../../../components/BusinessPhoneLink';
import { Container } from '../../../components/Container';
import { KakaoBusinessMap } from '../../../components/KakaoBusinessMap';
import { getPublicApi, phoneHref, PublicApiError, safeImageUrl, type ApiBusiness } from '../../../lib/businessApi';
import { getSiteSettings, siteOrigin } from '../../../lib/siteSettings';

type Props = { params: Promise<{ public_code: string }> };
type MiniHome = Pick<ApiBusiness, 'businessCode' | 'name' | 'serviceRegions' | 'services' | 'location' | 'representativeImage'> & {
  publicCode: string;
  introduction: string | null;
  phone: string | null;
  links: string[];
};
const miniHomePath = (code: string) => `/minihome/${encodeURIComponent(code)}`;
const loadMiniHome = cache(async (code: string) => {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(code)) notFound();
  try {
    const business = await getPublicApi<MiniHome>(`/businesses/mini-homes/${encodeURIComponent(code)}`);
    if (!business.publicCode || !business.location || !Array.isArray(business.serviceRegions) || !Array.isArray(business.services)) {
      throw new Error('미니홈 상세 정보를 제공하는 API 버전이 필요합니다.');
    }
    return business;
  } catch (error) {
    if (error instanceof PublicApiError && error.status === 404) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { public_code: code } = await params;
  const [business, settings] = await Promise.all([loadMiniHome(code), getSiteSettings()]);
  return {
    metadataBase: siteOrigin(settings),
    title: `${business.name} | 미니홈`,
    description: business.introduction?.replace(/\s+/g, ' ').trim().slice(0, 155)
      || `${business.name}의 서비스와 업체 위치를 확인하세요.`,
    alternates: { canonical: miniHomePath(business.publicCode) },
    robots: { index: settings.allowIndexing, follow: settings.allowIndexing },
  };
}

export default async function MiniHomePage({ params }: Props) {
  const { public_code: code } = await params;
  const business = await loadMiniHome(code);
  const { businessCode, name, introduction, serviceRegions, services, location, representativeImage, phone, links } = business;
  const image = safeImageUrl(representativeImage?.url);
  const address = [location.address, location.addressDetail].filter(Boolean).join(' ');

  return <Container>
    <main className="business-detail mini-home">
      <header className="business-detail-business-heading">
        {image && <BusinessImage url={image} alt="" className="business-detail-avatar" noImageFallback />}
        <h1>{name}</h1>
      </header>
      <article className="business-detail-card business-detail-top">
        <BusinessImage url={image} alt={representativeImage?.altText || name} className="business-detail-image" eager noImageFallback />
        <div className="business-detail-summary">
          <BusinessDescription description={introduction} />
          <dl className="business-detail-facts">
            <div className="business-detail-fact"><dt>서비스지역</dt><dd>{serviceRegions.length
              ? <div className="business-detail-chips">{serviceRegions.map(region => <span key={region}>{region}</span>)}</div>
              : <span className="business-detail-muted">등록된 서비스지역 정보가 없습니다.</span>}</dd></div>
            {services.length > 0 && <div className="business-detail-fact"><dt>서비스</dt><dd>
              <div className="business-detail-chips">{services.map(service => <span key={service}>{service}</span>)}</div>
            </dd></div>}
            <div className="business-detail-fact"><dt>업체주소</dt><dd>{address || '등록된 주소가 없습니다.'}
              {location.postcode && <span className="business-detail-postcode">우편번호 {location.postcode}</span>}
            </dd></div>
            <div className="business-detail-fact"><dt>링크</dt><dd><BusinessExternalLinks links={links ?? []} businessName={name} /></dd></div>
          </dl>
          <div className="business-detail-actions">
            {phone && phoneHref(phone)
              ? <BusinessPhoneLink code={businessCode} phone={phone} source="minihome" className="business-detail-phone">전화문의</BusinessPhoneLink>
              : <span className="business-detail-action-disabled">전화번호 정보가 없습니다.</span>}
          </div>
        </div>
      </article>
      <section className="business-detail-section business-detail-location">
        <h2>업체 위치</h2>
        {address && <p className="business-detail-address">{address}</p>}
        {location.address || (location.latitude && location.longitude)
          ? <KakaoBusinessMap name={name} address={location.address} latitude={location.latitude} longitude={location.longitude} />
          : <p className="business-detail-muted">등록된 주소가 없습니다.</p>}
      </section>
      <footer className="mini-home-credit">
        <p>이 페이지는 <a href="https://opendamoa.com/" className="header-logo">오픈<span className="header-logo-muted">다모아</span></a>에서 제공하는 페이지입니다.</p>
        <p className="mini-home-copyright">© OpenDamoa. All rights reserved.</p>
      </footer>
    </main>
  </Container>;
}
