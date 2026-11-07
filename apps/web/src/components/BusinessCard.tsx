import type { Business } from '../data/businesses';
import { phoneHref } from '../lib/businessApi';
import { BusinessImage } from './BusinessImage';
import { BusinessPhoneLink } from './BusinessPhoneLink';

export function BusinessCard({ business }: { business: Business }) {
  return <article className="business-card">
    <BusinessImage url={business.imageUrl ?? null} alt={business.imageAlt ?? business.name} className="business-image" />
    <div className="business-info">
      <div className="business-heading"><h3 className="business-card-name">{business.name}</h3><button type="button" disabled title="찜 기능 준비 중" aria-label={`${business.name} 찜 기능 준비 중`} className="business-favorite">♡</button></div>
      <p className="business-location">● {business.location}</p>
      <div className="business-tags">{business.tags.map(tag => <span key={tag} className="business-tag">{tag}</span>)}</div>
      <p className="business-description">{business.description}</p>
      <div className="business-actions">
        {business.phone && business.businessCode && phoneHref(business.phone) ? <BusinessPhoneLink code={business.businessCode} phone={business.phone} className="business-action business-action-phone">☎ 전화문의</BusinessPhoneLink> : <button disabled type="button" title="전화번호 준비 중" className="business-action business-action-phone">☎ 전화문의</button>}
        {business.businessCode ? <a href={`/business/${business.businessCode}`} className="business-action business-action-detail">상세보기</a> : <button disabled type="button" title="상세 페이지 준비 중" className="business-action business-action-detail">상세보기</button>}
      </div>
    </div>
  </article>;
}
