'use client';

import { useEffect, useState } from 'react';
import { useAdminListState } from './useAdminListState';
import './statistics.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Day = { date: string; uv: number; pv: number };
type Ranking = { businessCode: string; name: string; category: string | null; count: number };
type Report = { period: { start: string; end: string; days: number }; summary: { uv: number; pv: number; detailViews: number; phoneClicks: number; minihomeViews: number; averageDailyVisitors: number; pagesPerVisitor: number; newMembers: number; generalMembers: number; businessMembers: number }; daily: Day[]; pages: Array<{ path: string; pv: number; share: number }>; sources: Array<{ source: string; count: number }>; topViews: Ranking[]; topCalls: Ranking[] };
const number = (value: number) => value.toLocaleString('ko-KR');
const datePresets = [
  { label: '오늘', startOffset: 0, endOffset: 0 },
  { label: '어제', startOffset: 1, endOffset: 1 },
  { label: '최근 7일', startOffset: 6, endOffset: 0 },
  { label: '최근 30일', startOffset: 29, endOffset: 0 },
];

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
  const [range, setRange] = useAdminListState('statistics:range', { start: '', end: '' });
  const [draft, setDraft] = useState<{ start: string; end: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format();
  useEffect(() => {
    const controller = new AbortController();
    const query = range.start ? `?${new URLSearchParams(range)}` : '';
    fetch(`${api}/admin/site-stats/report${query}`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (response.status === 400) throw new Error('조회 기간은 오늘까지의 날짜로 최대 366일을 선택해 주세요.');
        if (!response.ok) throw new Error('통계를 불러오지 못했습니다.');
        const next = await response.json() as Report;
        if (range.start && (next.period.start !== range.start || next.period.end !== range.end)) {
          throw new Error('선택한 기간의 통계를 받지 못했습니다.');
        }
        if (!controller.signal.aborted) setReport(next);
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '통계 오류'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [range]);
  if (!report) return <section className="stats-panel" role={error ? 'alert' : 'status'}>
    {error || '통계를 불러오는 중입니다.'}
    {error && <button type="button" onClick={() => {
      setDraft(null);
      setError('');
      setLoading(true);
      setRange({ start: '', end: '' });
    }}>기본 기간으로 다시 조회</button>}
  </section>;
  const dates = draft ?? report.period;
  function applyRange(next: { start: string; end: string }) {
    setDraft(next);
    setError('');
    setLoading(true);
    setRange(next);
  }
  // 한국 시간으로 구한 날짜에서 달력 날짜만 이동해 월·연도 경계를 처리한다.
  const dateBefore = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) - offset * 86400000).toISOString().slice(0, 10);
  const s = report.summary;
  const cards = [['순방문자 (UV)', s.uv], ['페이지뷰 (PV)', s.pv], ['업체 상세 조회', s.detailViews], ['전화문의 클릭', s.phoneClicks], ['일평균 방문자', s.averageDailyVisitors], ['방문자당 페이지뷰', s.pagesPerVisitor], ['신규 회원가입', s.newMembers], ['미니홈 조회', s.minihomeViews]] as const;
  return <div className="admin-statistics"><header className="stats-heading"><h2>통계 관리</h2><span>{report.period.start} ~ {report.period.end} · 한국 시간</span></header>
    <form className="stats-period-form" aria-label="통계 조회 기간" onSubmit={event => {
      event.preventDefault();
      applyRange({ start: dates.start, end: dates.end });
    }}>
      <label>시작일 <input name="start" type="date" value={dates.start} onChange={event => setDraft({ start: event.target.value, end: dates.end })} max={today} required /></label>
      <label>종료일 <input name="end" type="date" value={dates.end} onChange={event => setDraft({ start: dates.start, end: event.target.value })} max={today} required /></label>
      <button type="submit" className="admin-primary" disabled={loading}>조회</button>
    </form>
    <div className="stats-period-presets" role="group" aria-label="빠른 기간 선택">
      {datePresets.map(({ label, startOffset, endOffset }) => {
        const next = { start: dateBefore(startOffset), end: dateBefore(endOffset) };
        return <button key={label} type="button" disabled={loading}
          aria-pressed={report.period.start === next.start && report.period.end === next.end}
          onClick={() => applyRange(next)}>{label}</button>;
      })}
    </div>
    {loading && <p className="stats-note" role="status">선택한 기간의 통계를 불러오는 중입니다.</p>}
    {error && <p className="stats-note" role="alert">{error}</p>}
    <div className="stats-cards">{cards.map(([label, value], index) => <article key={label} className="stats-card"><span>{label}</span><strong>{index === 4 || index === 5 ? value.toFixed(1) : number(value)}</strong></article>)}</div><p className="stats-note">UV는 기간 전체에서 중복을 제거한 방문자 수, PV는 실제 공개 페이지 이동·새로고침 수입니다. 현재 활성 관리자 세션의 새 방문은 제외됩니다. 이전 방문 기록에는 관리자 여부가 없어 과거 수치는 정확한 관리자 제외 통계가 아닙니다. 수집되지 않은 기록은 복원하지 않습니다.</p><div className="stats-charts"><DailyChart title="일별 순방문자 (UV)" daily={report.daily} metric="uv" /><DailyChart title="일별 페이지뷰 (PV)" daily={report.daily} metric="pv" /></div><div className="stats-sections"><section className="stats-panel"><h3>인기 방문 페이지 TOP 10</h3>{report.pages.length ? <ol className="stats-ranking">{report.pages.map((page, index) => <li key={page.path}><span>{index + 1}</span><a href={page.path}>{page.path}</a><strong>{number(page.pv)} · {(page.share * 100).toFixed(1)}%</strong></li>)}</ol> : <p className="stats-empty">기간 내 기록이 없습니다.</p>}</section><section className="stats-panel"><h3>신규 회원가입</h3><p>일반회원 {number(s.generalMembers)} · 사업자회원 {number(s.businessMembers)}</p></section><section className="stats-panel"><h3>방문 유입 경로</h3><p>{report.sources.length ? report.sources.map(item => `${({ direct: 'Direct', naver: 'Naver', google: 'Google', daum_kakao: 'Daum/Kakao', other: 'Other', uncollected: '과거 미수집' } as Record<string,string>)[item.source] ?? 'Other'} ${number(item.count)}`).join(' · ') : '기간 내 기록이 없습니다.'}</p><h3>포트폴리오 조회</h3><p className="stats-empty">포트폴리오 조회 이벤트가 수집되지 않아 수치를 표시하지 않습니다.</p></section><BusinessRanking title="상세 조회 상위 업체" rows={report.topViews} /><BusinessRanking title="전화문의 클릭 상위 업체" rows={report.topCalls} /></div></div>;
}
