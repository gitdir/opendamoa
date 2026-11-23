import type { ReactNode } from 'react';

export function Skeleton({ kind = 'text', className = '' }: {
  kind?: 'text' | 'image' | 'row'; className?: string;
}) {
  return <span aria-hidden="true" className={`skeleton skeleton-${kind} ${className}`} />;
}

export function SkeletonRegion({ label, className, children }: {
  label: string; className?: string; children: ReactNode;
}) {
  return <div className={className} role="status">
    <span className="skeleton-announcement">{label}</span>
    <div aria-hidden="true">{children}</div>
  </div>;
}

export function SkeletonTableRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return <>{Array.from({ length: rows }, (_, row) => <tr key={row} aria-hidden="true">
    {Array.from({ length: columns }, (_, column) => <td key={column}><Skeleton className="skeleton-short" /></td>)}
  </tr>)}</>;
}

export function SkeletonFields({ count = 3 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, index) => <div key={index} className="skeleton-lines">
    <Skeleton className="skeleton-short" /><Skeleton kind="row" />
  </div>)}</>;
}
