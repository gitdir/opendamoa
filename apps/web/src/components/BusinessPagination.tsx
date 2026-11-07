export function paginationItems(page: number, totalPages: number, windowSize = 9): number[] {
  if (totalPages <= 0) return [];
  const current = Math.min(Math.max(page, 1), totalPages);
  const visibleCount = Math.min(totalPages, windowSize);
  const start = Math.max(1, Math.min(current - Math.floor(visibleCount / 2), totalPages - visibleCount + 1));
  return Array.from({ length: visibleCount }, (_, offset) => start + offset);
}

function DoubleChevron({ direction }: { direction: 'left' | 'right' }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {direction === 'left' ? <><path d="m11 17-5-5 5-5" /><path d="m18 17-5-5 5-5" /></> : <><path d="m6 7 5 5-5 5" /><path d="m13 7 5 5-5 5" /></>}
  </svg>;
}

export function BusinessPagination({ pathname, query, page, totalPages }: { pathname: string; query: Record<string, string | string[]>; page: number; totalPages: number }) {
  if (totalPages <= 1) return null;
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  const href = (next: number) => {
    const params = new URLSearchParams();
    for (const [key, values] of Object.entries(query)) for (const value of Array.isArray(values) ? values : [values]) params.append(key, value);
    params.set('page', String(next));
    return `${pathname}?${params.toString()}`;
  };
  const numbers = (windowSize: number) => paginationItems(currentPage, totalPages, windowSize).map(number => number === currentPage
    ? <span key={number} aria-current="page" className="business-pagination-page is-active">{number}</span>
    : <a key={number} href={href(number)} aria-label={`${number}페이지`} className="business-pagination-page">{number}</a>);
  return <nav className="business-pagination" aria-label="업체 목록 페이지">
    {currentPage > 1 ? <a href={href(1)} aria-label="첫 페이지로 이동" className="business-pagination-arrow"><DoubleChevron direction="left" /></a> : <span aria-disabled="true" aria-label="첫 페이지로 이동" className="business-pagination-arrow"><DoubleChevron direction="left" /></span>}
    <span className="business-pagination-numbers business-pagination-desktop">{numbers(9)}</span>
    <span className="business-pagination-numbers business-pagination-mobile">{numbers(5)}</span>
    {currentPage < totalPages ? <a href={href(totalPages)} aria-label="마지막 페이지로 이동" className="business-pagination-arrow"><DoubleChevron direction="right" /></a> : <span aria-disabled="true" aria-label="마지막 페이지로 이동" className="business-pagination-arrow"><DoubleChevron direction="right" /></span>}
  </nav>;
}
