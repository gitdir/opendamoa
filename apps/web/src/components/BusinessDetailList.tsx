'use client';

import { useEffect, useState } from 'react';
import { BusinessCard } from './BusinessCard';
import { Pagination } from './Pagination';
import { toBusiness, type BusinessPage } from '../lib/businessApi';
import { businessListContext, type BusinessListContext } from '../lib/businessListContext';

function contextFromLocation(): BusinessListContext {
  return businessListContext(contextFromParams(new URLSearchParams(window.location.search)));
}

export function BusinessDetailList({ currentBusinessCode, initialContext, initialData }: { currentBusinessCode: string; initialContext: BusinessListContext; initialData: BusinessPage | null }) {
  const [context, setContext] = useState(initialContext);
  const [data, setData] = useState(initialData);
  const [dataQuery, setDataQuery] = useState(initialContext.query);
  const [error, setError] = useState(initialData === null);

  useEffect(() => {
    const onPopState = () => setContext(contextFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (context.query === dataQuery && data) return;
    const controller = new AbortController();
    // 상세 내용은 유지하고 목록 페이지만 새로 요청한다.
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}${context.apiPath}`, { cache: 'no-store', signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('목록 요청 실패'); return response.json() as Promise<BusinessPage>; })
      .then(result => { setData(result); setDataQuery(context.query); setError(false); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [context, data, dataQuery]);

  const changePage = (page: number) => {
    const params = new URLSearchParams(context.query);
    params.set('page', String(page));
    const next = businessListContext(contextFromParams(params));
    window.history.pushState(null, '', `${window.location.pathname}?${next.query}`);
    setContext(next);
  };

  return <section className="business-detail-list" aria-label="업체 목록">
    <h2 className="business-section-title">업체 목록</h2>
    {error ? <p className="results-empty" role="status">업체 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : data && dataQuery === context.query ? data.items.length ? <><div className="business-grid">{data.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} listQuery={context.query} currentBusinessCode={currentBusinessCode} />)}</div><Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={changePage} ariaLabel="업체 목록 페이지" /></> : <p className="results-empty">표시할 업체가 없습니다.</p> : <p className="results-empty" role="status">업체 목록을 불러오는 중입니다.</p>}
  </section>;
}

function contextFromParams(params: URLSearchParams): Record<string, string | string[]> {
  const raw: Record<string, string | string[]> = {};
  params.forEach((value, key) => {
    const previous = raw[key];
    raw[key] = previous === undefined ? value : Array.isArray(previous) ? [...previous, value] : [previous, value];
  });
  return raw;
}
