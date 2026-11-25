'use client';

import Link, { useLinkStatus } from 'next/link';

export function paginationItems(page: number, totalPages: number, windowSize = 9): number[] {
  if (!Number.isFinite(totalPages) || totalPages < 1) return [];
  const count = Math.trunc(totalPages);
  const current = Math.min(Math.max(Math.trunc(page) || 1, 1), count);
  const visibleCount = Math.min(count, windowSize);
  const start = Math.max(1, Math.min(current - Math.floor(visibleCount / 2), count - visibleCount + 1));
  return Array.from({ length: visibleCount }, (_, offset) => start + offset);
}

function DoubleChevron({ direction }: { direction: 'left' | 'right' }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {direction === 'left' ? <><path d="m11 17-5-5 5-5" /><path d="m18 17-5-5 5-5" /></> : <><path d="m6 7 5 5-5 5" /><path d="m13 7 5 5-5 5" /></>}
  </svg>;
}

function PendingPageLink() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden="true" className="site-pagination-pending" /> : null;
}

type PaginationProps = { page: number; totalPages: number; ariaLabel?: string } & (
  | { pathname: string; query: Record<string, string | string[]>; pageParam?: string; onPageChange?: never }
  | { pathname?: never; query?: never; pageParam?: never; onPageChange: (page: number) => void }
);

export function Pagination({ page, totalPages, ariaLabel = '페이지 이동', ...navigation }: PaginationProps) {
  if (!Number.isFinite(totalPages) || totalPages <= 1) return null;
  const pageCount = Math.trunc(totalPages);
  const currentPage = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount);
  const href = (next: number) => {
    const params = new URLSearchParams();
    if (!navigation.pathname) return '';
    for (const [key, values] of Object.entries(navigation.query)) for (const value of Array.isArray(values) ? values : [values]) params.append(key, value);
    params.set(navigation.pageParam ?? 'page', String(next));
    return `${navigation.pathname}?${params.toString()}`;
  };
  const control = (number: number, className: string, label: string, content: React.ReactNode) => navigation.onPageChange
    ? <button type="button" className={className} aria-label={label} onClick={() => navigation.onPageChange(number)}>{content}</button>
    : <Link href={href(number)} className={className} aria-label={label}>{content}<PendingPageLink /></Link>;
  const numbers = (windowSize: number) => paginationItems(currentPage, totalPages, windowSize).map(number => number === currentPage
    ? <span key={number} aria-current="page" className="site-pagination-page is-active">{number}</span>
    : <span key={number} className="site-pagination-control">{control(number, 'site-pagination-page', `${number}페이지`, number)}</span>);
  return <nav className="site-pagination" aria-label={ariaLabel}>
    {currentPage > 1 ? control(1, 'site-pagination-arrow', '첫 페이지', <DoubleChevron direction="left" />) : <span aria-disabled="true" aria-label="첫 페이지" className="site-pagination-arrow"><DoubleChevron direction="left" /></span>}
    <span className="site-pagination-numbers site-pagination-desktop">{numbers(9)}</span>
    <span className="site-pagination-numbers site-pagination-mobile">{numbers(5)}</span>
    {currentPage < pageCount ? control(pageCount, 'site-pagination-arrow', '마지막 페이지', <DoubleChevron direction="right" />) : <span aria-disabled="true" aria-label="마지막 페이지" className="site-pagination-arrow"><DoubleChevron direction="right" /></span>}
  </nav>;
}
