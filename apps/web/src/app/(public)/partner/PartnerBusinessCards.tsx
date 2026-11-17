'use client';

import { BusinessImage } from '../../../components/BusinessImage';
import { safeImageUrl } from '../../../lib/businessApi';
import './partner.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
export type ManagedBusiness = {
  businessCode: string; name: string; description: string | null; phone: string | null;
  approvalStatus: string; publicationStatus: string; operationalStatus: string;
  serviceRegions: unknown; serviceNames: string | null; categoryNames: string | null;
  paidUntil: string | null; hasPendingPaidApplication: number;
  phoneClickCount: number; monthlyPhoneClickCount: number; representativeImageUrl: string | null;
};
export type Registration = {
  idx: number; businessName: string; categoryName: string; serviceRegions: unknown; services: unknown;
  statusCode: string; rejectionReason: string | null; createdAt: string; hasImage: boolean;
};

function entries(value: unknown): string[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch { return String(value).split(',').map(item => item.trim()).filter(Boolean); }
  }
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())) : [];
}

function paidEndDate(value:string|null):string|null {
  if(!value)return null;
  const kst=new Date(new Date(value).getTime()+9*60*60*1000);
  if(Number.isNaN(kst.getTime()))return null;
  const boundary=kst.getUTCHours()===0&&kst.getUTCMinutes()===0&&kst.getUTCSeconds()===0&&kst.getUTCMilliseconds()===0;
  return new Date(kst.getTime()-(boundary?86400000:0)).toISOString().slice(0,10);
}
function remainingDays(endDate:string|null):number|null {
  if(!endDate)return null;
  const today=new Date(Date.now()+9*60*60*1000).toISOString().slice(0,10);
  return Math.round((Date.parse(`${endDate}T00:00:00Z`)-Date.parse(`${today}T00:00:00Z`))/86400000)+1;
}

function CardDetails({ category, regions, services, publication, paid }: { category: string; regions: unknown; services: unknown; publication?: string; paid?: string }) {
  const regionNames = entries(regions);
  const serviceNames = entries(services);
  return <div className="partner-business-details">
    <div className="partner-business-meta"><span>{category || '카테고리 미등록'}</span>{publication && <span>{publication}</span>}{paid && <span className="partner-business-paid-label">{paid}</span>}</div>
    <div className="partner-business-region"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a8 8 0 0 0-8 8c0 5.4 8 12 8 12s8-6.6 8-12a8 8 0 0 0-8-8Z"/><circle cx="12" cy="10" r="2.7" fill="#fff"/></svg><span>시공지역</span>{regionNames.length ? regionNames.map((region, index) => <span className="partner-business-region-chip" key={`${region}-${index}`}>{region}</span>) : <span className="partner-business-muted">미등록</span>}</div>
    <div className="partner-business-service-list" aria-label="제공 서비스">{serviceNames.length ? serviceNames.map((service, index) => <span key={`${service}-${index}`}>{service}</span>) : <span className="partner-business-muted">서비스 미등록</span>}</div>
  </div>;
}

export function PartnerBusinessCards({ businesses, registrations, savingCode, onToggle, onEdit, onPaid }: {
  businesses: ManagedBusiness[]; registrations: Registration[]; savingCode: string;
  onToggle: (business: ManagedBusiness) => void; onEdit: (code: string) => void; onPaid?: (code: string) => void;
}) {
  const applications = registrations.filter(item => item.statusCode === 'pending' || item.statusCode === 'rejected');
  return <section className="partner-panel partner-business-panel">
    <div className="partner-business-grid">
      {applications.map(item => <article className="partner-business-card" key={`application-${item.idx}`}>
        <BusinessImage className="partner-business-image" url={item.hasImage ? `${api}/partner/registrations/${item.idx}/image` : null} alt={item.businessName} />
        <div className="partner-business-card-body">
          <span className={`partner-business-status ${item.statusCode === 'pending' ? 'is-pending' : 'is-rejected'}`}>{item.statusCode === 'pending' ? '승인 대기' : '반려'}</span>
          <h3>{item.businessName}</h3>
          <CardDetails category={item.categoryName} regions={item.serviceRegions} services={item.services} publication="비노출" paid="무료" />
          {item.rejectionReason && <p className="partner-business-reason">반려 사유: {item.rejectionReason}</p>}
        </div>
      </article>)}
      {businesses.map(item => {
        const eligible = item.approvalStatus === 'approved' && item.operationalStatus === 'active';
        const image = item.representativeImageUrl?.startsWith('/business-images/') ? `${api}/partner/businesses/${item.businessCode}/image` : safeImageUrl(item.representativeImageUrl);
        const activeUntil = item.paidUntil && new Date(item.paidUntil).getTime() > Date.now();
        const paid = activeUntil && eligible && item.publicationStatus === 'published';
        const endDate=paidEndDate(item.paidUntil),days=remainingDays(endDate);
        const paidLabel = paid ? '유료' : item.hasPendingPaidApplication ? '입금 확인 대기' : item.paidUntil && !activeUntil ? '무료 · 기간 만료' : '무료';
        return <article className="partner-business-card" key={item.businessCode}>
          <BusinessImage className="partner-business-image" url={image} alt={item.name} />
          <div className="partner-business-card-body">
            <span className={`partner-business-status ${eligible ? 'is-approved' : 'is-pending'}`}>{item.approvalStatus === 'approved' ? '승인' : item.approvalStatus === 'rejected' ? '반려' : '승인 대기'}</span>
            <h3>{item.name}</h3>
            <CardDetails category={item.categoryNames ?? ''} regions={item.serviceRegions} services={item.serviceNames} publication={item.publicationStatus === 'published' ? '노출 중' : '비노출'} paid={paidLabel} />
            {endDate&&<p className="partner-paid-until">유료 종료일: {endDate}{days!==null&&days>0?` · ${days}일 남음`:''}</p>}
            {endDate&&days!==null&&days<=14&&<p className={`partner-paid-reminder ${days<=7?'is-urgent':''}`}>{days<=0?'유료 이용기간이 만료되었습니다.':`유료 이용기간이 ${days}일 남았습니다.`} 기간 연장을 신청할 수 있습니다.</p>}
            {eligible && <div className="partner-business-stats"><span>전화 버튼 클릭 {Number(item.phoneClickCount).toLocaleString('ko-KR')}</span><span>이번 달 클릭 {Number(item.monthlyPhoneClickCount).toLocaleString('ko-KR')}</span></div>}
            <div className="partner-business-actions">
              <button type="button" className={item.publicationStatus === 'published' ? 'partner-business-hide' : 'partner-business-show'} disabled={!eligible || savingCode === item.businessCode} onClick={() => onToggle(item)}>{savingCode === item.businessCode ? '저장 중…' : item.publicationStatus === 'published' ? '비노출' : '노출'}</button>
              <button type="button" className="partner-business-edit" disabled={!eligible} onClick={() => onEdit(item.businessCode)}>수정</button>
            </div>
            {eligible && <a className="partner-portfolio-open" href={`/mypage?tab=portfolio&action=create&business=${encodeURIComponent(item.businessCode)}`}>포트폴리오 등록</a>}
            {onPaid && <button type="button" className="partner-paid-open" disabled={!eligible || (item.publicationStatus !== 'published' && !item.hasPendingPaidApplication)} onClick={() => onPaid(item.businessCode)}>{item.hasPendingPaidApplication ? '입금 확인 대기' : item.paidUntil ? '기간 연장' : '유료업체 등록'}</button>}
          </div>
        </article>;
      })}
    </div>
  </section>;
}
