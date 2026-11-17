'use client';

import { useEffect, useState } from 'react';
import './statistics.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Day = { date: string; uv: number; pv: number };
type Ranking = { businessCode: string; name: string; category: string | null; count: number };
type Report = { period: { start: string; end: string; days: number }; summary: { uv: number; pv: number; detailViews: number; phoneClicks: number; minihomeViews: number; averageDailyVisitors: number; pagesPerVisitor: number; newMembers: number; generalMembers: number; businessMembers: number }; daily: Day[]; pages: Array<{ path: string; pv: number; share: number }>; sources: Array<{ source: string; count: number }>; topViews: Ranking[]; topCalls: Ranking[]; operations: { published: number; paid: number; free: number; pending: number } };
const number = (value: number) => value.toLocaleString('ko-KR');

function DailyChart({ title, daily, metric }: { title: string; daily: Day[]; metric: 'uv' | 'pv' }) {
  const maximum = Math.max(1, ...daily.map(day => day[metric]));
  const points = daily.map((day, index) => ({ x: 36 + index * 624 / Math.max(1, daily.length - 1), y: 150 - day[metric] * 120 / maximum, day }));
  return <section className="stats-panel"><h3>{title}</h3><div className="stats-chart"><svg viewBox="0 0 680 190" role="img" aria-label={`${title}: ${daily.map(day => `${day.date} ${day[metric]}${metric === 'uv' ? '명' : '회'}`).join(', ')}`}><line x1="36" y1="150" x2="660" y2="150" stroke="#dbe3ee" /><line x1="36" y1="30" x2="36" y2="150" stroke="#dbe3ee" /><text x="28" y="34" textAnchor="end">{number(maximum)}</text><text x="28" y="153" textAnchor="end">0</text><polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="#e82940" strokeWidth="2.5" strokeLinejoin="round" />{points.map(point => <circle key={point.day.date} cx={point.x} cy={point.y} r="5" fill="#e82940" tabIndex={0}><title>{point.day.date}: {number(point.day[metric])}</title></circle>)}<text x="36" y="178">{daily[0]?.date.slice(5)}</text><text x="660" y="178" textAnchor="end">{daily.at(-1)?.date.slice(5)}</text></svg></div></section>;
}

function BusinessRanking({ title, rows }: { title: string; rows: Ranking[] }) {
  return <section className="stats-panel"><h3>{title}</h3>{rows.length ? <ol className="stats-ranking">{rows.map((row, index) => <li key={row.businessCode}><span>{index + 1}</span><a href={`/business/${row.businessCode}`}>{row.name}</a><small>{row.category || '카테고리 미지정'}</small><strong>{number(row.count)}</strong></li>)}</ol> : <p className="stats-empty">기간 내 기록이 없습니다.</p>}</section>;
}

export function AdminStatistics() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { const controller = new AbortController(); fetch(`${api}/admin/site-stats/report`, { credentials: 'include', cache: 'no-store', signal: controller.signal }).then(async response => { if (!response.ok) throw new Error('통계를 불러오지 못했습니다.'); return response.json() as Promise<Report>; }).then(setReport).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '통계 오류'); }); return () => controller.abort(); }, []);
  if (error) return <section className="stats-panel" role="alert">{error}</section>;
  if (!report) return <section className="stats-panel" role="status">통계를 불러오는 중입니다.</section>;
  const s = report.summary;
  const cards = [['순방문자 (UV)', s.uv], ['페이지뷰 (PV)', s.pv], ['업체 상세 조회', s.detailViews], ['전화문의 클릭', s.phoneClicks], ['일평균 방문자', s.averageDailyVisitors], ['방문자당 페이지뷰', s.pagesPerVisitor], ['신규 회원가입', s.newMembers], ['미니홈 조회', s.minihomeViews]] as const;
  return <div className="admin-statistics"><header className="stats-heading"><h2>통계 관리</h2><span>{report.period.start} ~ {report.period.end} · 한국 시간</span></header><div className="stats-cards">{cards.map(([label, value], index) => <article key={label} className="stats-card"><span>{label}</span><strong>{index === 4 || index === 5 ? value.toFixed(1) : number(value)}</strong></article>)}</div><p className="stats-note">UV는 기간 전체에서 중복을 제거한 방문자 수, PV는 실제 공개 페이지 이동·새로고침 수입니다. 현재 활성 관리자 세션의 새 방문은 제외됩니다. 이전 방문 기록에는 관리자 여부가 없어 과거 수치는 정확한 관리자 제외 통계가 아닙니다. 수집되지 않은 기록은 복원하지 않습니다.</p><div className="stats-charts"><DailyChart title="일별 순방문자 (UV)" daily={report.daily} metric="uv" /><DailyChart title="일별 페이지뷰 (PV)" daily={report.daily} metric="pv" /></div><div className="stats-sections"><section className="stats-panel"><h3>인기 방문 페이지 TOP 10</h3>{report.pages.length ? <ol className="stats-ranking">{report.pages.map((page, index) => <li key={page.path}><span>{index + 1}</span><a href={page.path}>{page.path}</a><strong>{number(page.pv)} · {(page.share * 100).toFixed(1)}%</strong></li>)}</ol> : <p className="stats-empty">기간 내 기록이 없습니다.</p>}</section><section className="stats-panel"><h3>신규 회원가입</h3><p>일반회원 {number(s.generalMembers)} · 사업자회원 {number(s.businessMembers)}</p><h3>업체 운영 현황</h3><p>공개 업체 {number(report.operations.published)} · 유료 {number(report.operations.paid)} · 무료 {number(report.operations.free)} · 등록 대기 {number(report.operations.pending)}</p></section><section className="stats-panel"><h3>방문 유입 경로</h3><p>{report.sources.length ? report.sources.map(item => `${({ direct: 'Direct', naver: 'Naver', google: 'Google', daum_kakao: 'Daum/Kakao', other: 'Other', uncollected: '과거 미수집' } as Record<string,string>)[item.source] ?? 'Other'} ${number(item.count)}`).join(' · ') : '기간 내 기록이 없습니다.'}</p><h3>포트폴리오 조회</h3><p className="stats-empty">포트폴리오 조회 이벤트가 수집되지 않아 수치를 표시하지 않습니다.</p></section><BusinessRanking title="상세 조회 상위 업체" rows={report.topViews} /><BusinessRanking title="전화문의 클릭 상위 업체" rows={report.topCalls} /></div></div>;
}
