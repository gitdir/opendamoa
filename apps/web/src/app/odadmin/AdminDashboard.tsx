'use client';

import Link from 'next/link';
import { Skeleton, SkeletonRegion } from '../../components/Skeleton';
import { useEffect, useState } from 'react';
import './dashboard.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Day = { date: string; uv: number; pv: number };
type Pair = { today: number; yesterday: number };
type Dashboard = {
  date: string;
  visitors: { today: Day; last7Days: { uv: number; pv: number }; daily: Day[] } | null;
  pending: { businessApplications: number; partnerApplications: number; paidApplications: number; tossPos: number; inquiries: number } | null;
  activity: { members: Pair & { general: number; business: number }; businessApplications: Pair; tossPos: Pair; phoneClicks: Pair } | null;
  businesses: { total: number; published: number; free: number; paid: number; expiring: number; hidden: number } | null;
  recent: Array<{ type: string; name: string; status: string; createdAt: string; path: string }> | null;
  landing: { total:number; active:number; ended:number; expiring:number } | null;
};
const number = (value: number) => value.toLocaleString('ko-KR');
const pendingCards = [
  { key:'businessApplications', label:'업체 등록 승인 대기', href:'/odadmin/applications' },
  { key:'partnerApplications', label:'사업자회원 승인 대기', href:'/odadmin/partner-applications' },
  { key:'paidApplications', label:'유료업체 신청 대기', href:'/odadmin/paid-applications' },
  { key:'tossPos', label:'토스 POS 신규 문의', href:'/odadmin/toss-pos' },
  { key:'inquiries', label:'기타 상담 대기', href:'/odadmin/inquiries' },
] as const;
const quickLinks = [
  ['업체 관리','/odadmin/businesses'],['업체 등록 신청','/odadmin/applications'],['사업자회원 신청 관리','/odadmin/partner-applications'],
  ['유료업체 신청 관리','/odadmin/paid-applications'],['토스 POS 상담관리','/odadmin/toss-pos'],['랜딩제작업체 관리','/odadmin/landing-customers'],['통계 관리','/odadmin/stats'],
] as const;
const typeLabels: Record<string,string> = { business:'업체 등록 신청',partner:'사업자회원 신청',paid:'유료업체 신청',toss:'토스 POS 상담',inquiry:'일반 상담' };
const statusLabels: Record<string,string> = { pending:'대기',received:'문의접수',new:'신규' };

function Unavailable({ retry }: { retry: () => void }) { return <div className="dashboard-unavailable" role="status">정보를 불러오지 못했습니다. <button type="button" onClick={retry}>다시 시도</button></div>; }

function VisitorsChart({ days }: { days: Day[] }) {
  const max = Math.max(1,...days.flatMap(day => [day.uv,day.pv]));
  const x = (index: number) => 38 + index * 592 / Math.max(1,days.length-1);
  const y = (count: number) => 136 - count * 108 / max;
  const points = (key: 'uv' | 'pv') => days.map((day,index) => `${x(index)},${y(day[key])}`).join(' ');
  return <div className="dashboard-chart"><svg viewBox="0 0 660 172" role="img" aria-label={`최근 7일 방문 추이: ${days.map(day => `${day.date} UV ${day.uv}, PV ${day.pv}`).join('; ')}`}><line x1="38" y1="136" x2="630" y2="136" stroke="#dce4ef" /><text x="30" y="32" textAnchor="end">{number(max)}</text><text x="30" y="139" textAnchor="end">0</text><polyline points={points('uv')} fill="none" stroke="#e82940" strokeWidth="2.5" /><polyline points={points('pv')} fill="none" stroke="#244b82" strokeWidth="2.5" />{days.map((day,index) => <g key={day.date}><circle cx={x(index)} cy={y(day.uv)} r="5" fill="#e82940" tabIndex={0}><title>{day.date} · UV {number(day.uv)}</title></circle><circle cx={x(index)} cy={y(day.pv)} r="5" fill="#244b82" tabIndex={0}><title>{day.date} · PV {number(day.pv)}</title></circle><text x={x(index)} y="160" textAnchor="middle">{day.date.slice(5)}</text></g>)}</svg><div className="dashboard-chart-legend"><span><i className="is-uv" />UV</span><span><i className="is-pv" />PV</span></div></div>;
}

export function AdminDashboard() {
  const [data,setData] = useState<Dashboard | null>(null);
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  useEffect(() => { const controller=new AbortController(); setError(''); fetch(`${api}/admin/dashboard`,{credentials:'include',cache:'no-store',signal:controller.signal}).then(async response => { if(!response.ok) throw new Error('대시보드를 불러오지 못했습니다.'); return response.json() as Promise<Dashboard>; }).then(setData).catch(cause => { if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'조회 오류'); }); return () => controller.abort(); },[retry]);
  const reload=() => setRetry(value=>value+1);
  const currentDate = data?.date ? new Date(`${data.date}T00:00:00+09:00`).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',weekday:'long'}) : '';
  const activity = data?.activity;
  const operations = data?.businesses;
  return <div className="admin-operations-dashboard"><header className="dashboard-heading"><div><h2>대시보드</h2><p>오픈다모아 운영 현황을 한눈에 확인할 수 있습니다.</p></div><span>{currentDate || '한국 시간 기준'}</span></header>{error&&<Unavailable retry={reload} />}{!data&&!error&&<SkeletonRegion label="운영 현황을 불러오는 중입니다."><div className="dashboard-pending-grid">{pendingCards.map(card => <div key={card.href} className="dashboard-pending-card skeleton-lines"><Skeleton className="skeleton-short" /><Skeleton className="skeleton-title" /><Skeleton /></div>)}</div></SkeletonRegion>}{data&&<>
    <section><h3>처리 대기 현황</h3>{data.pending ? <div className="dashboard-pending-grid">{pendingCards.map(card=><Link key={card.key} href={card.href} className="dashboard-pending-card"><span>{card.label}</span><strong>{number(data.pending![card.key])}</strong><small>관리 화면으로 이동 →</small></Link>)}</div> : <Unavailable retry={reload} />}</section>
    <section><div className="dashboard-section-heading"><h3>방문 현황</h3><Link href="/odadmin/stats">자세한 통계 보기 →</Link></div>{data.visitors ? <><div className="dashboard-metrics">{[['오늘 순방문자 (UV)',data.visitors.today.uv],['오늘 페이지뷰 (PV)',data.visitors.today.pv],['최근 7일 순방문자 (UV)',data.visitors.last7Days.uv],['최근 7일 페이지뷰 (PV)',data.visitors.last7Days.pv]].map(([label,value])=><div key={String(label)} className="dashboard-metric"><span>{label}</span><strong>{number(Number(value))}</strong></div>)}</div><div className="dashboard-chart-panel"><h4>최근 7일 방문 추이</h4><VisitorsChart days={data.visitors.daily} /></div><p className="dashboard-note">7일 UV는 기간 전체에서 중복을 제거한 방문자 수입니다. 현재 활성 관리자 세션의 새 방문은 기록되지 않습니다. 과거 수집분에는 관리자 여부가 남아 있지 않습니다.</p></> : <Unavailable retry={reload} />}</section>
    <section><h3>오늘의 활동</h3>{activity ? <div className="dashboard-metrics">{[['오늘 신규 회원가입',activity.members,`일반 ${number(activity.members.general)} · 사업자 ${number(activity.members.business)}`],['오늘 업체 등록 신청',activity.businessApplications,''],['오늘 토스 POS 상담 신청',activity.tossPos,''],['오늘 업체 전화문의 클릭',activity.phoneClicks,'']].map(([label,pair,extra])=><div key={String(label)} className="dashboard-metric"><span>{String(label)}</span><strong>{number((pair as Pair).today)}</strong><small>어제 {number((pair as Pair).yesterday)}{extra ? ` · ${extra}` : ''}</small></div>)}</div> : <Unavailable retry={reload} />}</section>
    <section><h3>업체 운영 현황</h3>{operations ? <><div className="dashboard-metrics dashboard-business-metrics">{[['전체 업체 수',operations.total],['현재 공개 중',operations.published],['무료업체',operations.free],['유료업체',operations.paid],['7일 내 유료 만료',operations.expiring],['비노출 업체',operations.hidden]].map(([label,value])=><Link key={String(label)} href="/odadmin/businesses" className="dashboard-metric"><span>{label}</span><strong>{number(Number(value))}</strong></Link>)}</div><p className="dashboard-note">전체 업체는 삭제되지 않은 업체를 포함합니다. 무료·유료는 승인·공개·운영 중인 업체만 분류하며 유료는 현재 만료 전 기준입니다. 비노출은 삭제되지 않은 숨김 업체입니다.</p></> : <Unavailable retry={reload} />}</section>
    <section><h3>랜딩제작업체 현황</h3>{data.landing ? <div className="dashboard-metrics">{[["사용중",data.landing.active],["30일 내 종료 예정",data.landing.expiring],["종료",data.landing.ended]].map(([label,value])=><Link key={String(label)} href="/odadmin/landing-customers" className="dashboard-metric"><span>{label}</span><strong>{number(Number(value))}</strong></Link>)}</div> : <Unavailable retry={reload} />}</section>
    <section><h3>최근 신청 및 문의</h3>{data.recent ? data.recent.length ? <div className="dashboard-work-queue"><table><thead><tr><th>유형</th><th>업체·신청명</th><th>신청일</th><th>상태</th><th>관리</th></tr></thead><tbody>{data.recent.map((item,index)=><tr key={`${item.type}-${index}-${item.createdAt}`}><td>{typeLabels[item.type]??item.type}</td><td>{item.name}</td><td>{new Date(item.createdAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</td><td>{statusLabels[item.status]??item.status}</td><td><Link href={item.path}>관리하기</Link></td></tr>)}</tbody></table></div> : <p className="dashboard-empty">현재 처리 대기 중인 신청·문의가 없습니다.</p> : <Unavailable retry={reload} />}</section>
    <section><h3>빠른 이동</h3><nav className="dashboard-quick-links" aria-label="관리자 빠른 이동">{quickLinks.map(([label,href])=><Link key={href} href={href}>{label}</Link>)}</nav></section>
  </>}</div>;
}
