'use client';

export function PublicLoadingOverlay({ active = true }: { active?: boolean }) {
  if (!active) return null;
  return <div className="public-loading-overlay" role="status" aria-live="polite" aria-label="불러오는 중">
    <div className="public-loading-content"><span className="public-loading-spinner" aria-hidden="true" /><span>불러오는 중...</span></div>
  </div>;
}
