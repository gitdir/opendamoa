import { Skeleton, SkeletonRegion } from './Skeleton';

export function BusinessSearchSkeleton({ signs = false }: { signs?: boolean }) {
  return <div className={`home-search-panel ${signs ? 'signs-filter-panel' : 'home-business-search'}`}>
    <SkeletonRegion label="검색 조건을 불러오는 중입니다.">
      <div className="skeleton-lines"><Skeleton className="skeleton-title" /><Skeleton className="skeleton-short" /></div>
      <div className="skeleton-search-controls">
        {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} kind="row" />)}
      </div>
      <Skeleton className="skeleton-short" />
    </SkeletonRegion>
  </div>;
}

export function BusinessGridSkeleton({ gridClass = '', count = 6 }: { gridClass?: string; count?: number }) {
  return <SkeletonRegion label="업체 목록을 불러오는 중입니다.">
    <div className={`business-grid ${gridClass}`}>
      {Array.from({ length: count }, (_, index) => <div className="business-card" key={index}>
        <Skeleton kind="image" className="business-image" />
        <div className="business-info skeleton-lines">
          <Skeleton className="skeleton-title" /><Skeleton className="skeleton-short" />
          <Skeleton /><Skeleton className="skeleton-short" /><Skeleton kind="row" />
        </div>
      </div>)}
    </div>
  </SkeletonRegion>;
}

export function FranchiseListSkeleton() {
  return <SkeletonRegion label="브랜드 목록을 불러오는 중입니다." className="franchise-catalog">
    <div className="franchise-filters skeleton-controls">
      {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} kind="row" />)}
    </div>
    <div className="franchise-results-bar"><Skeleton className="skeleton-title" /></div>
    <ul className="franchise-list">
      {Array.from({ length: 8 }, (_, index) => <li className="franchise-card" key={index}>
        <div className="franchise-card-link skeleton-catalog-card">
          <div className="franchise-card-header">
            <Skeleton kind="image" className="franchise-industry-icon" />
            <div className="franchise-card-heading skeleton-lines"><Skeleton /><Skeleton className="skeleton-short" /></div>
          </div>
          <dl>{Array.from({ length: 4 }, (_, row) => <div key={row}>
            <dt><Skeleton className="skeleton-label" /></dt><dd><Skeleton className="skeleton-label" /></dd>
          </div>)}</dl>
        </div>
      </li>)}
    </ul>
  </SkeletonRegion>;
}
