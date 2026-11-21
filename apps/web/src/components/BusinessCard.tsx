import type { Business } from '../data/businesses';
import Link from 'next/link';
import { businessHref, phoneHref } from '../lib/businessApi';
import { BusinessImage } from './BusinessImage';
import { BusinessPhoneLink } from './BusinessPhoneLink';

export function BusinessCard({ business, listQuery, currentBusinessCode }: { business: Business; listQuery?: string; currentBusinessCode?: string }) {
  const regions = Array.isArray(business.serviceRegions) ? business.serviceRegions.filter(region => typeof region === 'string' && region.trim()).slice(0, 3) : [];
  const detailHref = business.businessCode ? `${businessHref(business.businessCode)}${listQuery ? `?${listQuery}` : ''}` : null;
  const isCurrentBusiness = Boolean(business.businessCode && currentBusinessCode === business.businessCode);
  return <article className={`business-card${isCurrentBusiness ? ' is-current-business' : ''}`}>
    <BusinessImage url={business.imageUrl ?? null} alt={business.imageAlt ?? business.name} className="business-image" href={detailHref ?? undefined} noImageFallback />
    <div className="business-info">
      <div className="business-heading"><h3 className="business-card-name">{business.isPaid && <span className="business-paid-badge">유료 광고</span>}{detailHref ? <Link href={detailHref} className="business-card-name-link">{business.name}</Link> : business.name}</h3>{isCurrentBusiness ? <div className="business-current-actions"><span className="business-current-badge">✓ 현재 업체</span><button type="button" disabled title="찜 기능 준비 중" aria-label={`${business.name} 찜 기능 준비 중`} className="business-favorite">♡</button></div> : <button type="button" disabled title="찜 기능 준비 중" aria-label={`${business.name} 찜 기능 준비 중`} className="business-favorite">♡</button>}</div>
      <div className="business-region-row"><span className="business-region-label"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a8 8 0 0 0-8 8c0 5.4 8 12 8 12s8-6.6 8-12a8 8 0 0 0-8-8Z"/><circle cx="12" cy="10" r="2.7" fill="#fff"/></svg>시공지역</span><span className="business-region-divider" aria-hidden="true" />{regions.length ? <span className="business-region-badges">{regions.map((region, index) => <span className="business-region-badge" key={`${region}-${index}`}>{region}</span>)}</span> : <span className="business-region-empty">미등록</span>}</div>
      <div className="business-tags">{business.tags.map(tag => <span key={tag} className="business-tag">{tag}</span>)}</div>
      <p className="business-description">{business.description}</p>
      <div className="business-actions">
        {business.phone && business.businessCode && phoneHref(business.phone) ? <BusinessPhoneLink code={business.businessCode} phone={business.phone} className="business-action business-action-phone">☎ 전화문의</BusinessPhoneLink> : <button disabled type="button" title="전화번호 준비 중" className="business-action business-action-phone">☎ 전화문의</button>}
        {detailHref ? <Link href={detailHref} className="business-action business-action-detail">상세보기</Link> : <button disabled type="button" title="상세 페이지 준비 중" className="business-action business-action-detail">상세보기</button>}
      </div>
    </div>
  </article>;
}
