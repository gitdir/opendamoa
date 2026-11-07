'use client';

import { useState } from 'react';

export function BusinessDescription({ description }: { description: string | null }) {
  const [expanded, setExpanded] = useState(false);
  const content = description?.trim() || '등록된 소개가 없습니다.';
  const canExpand = content.length > 180 || content.split(/\r?\n/).length > 5;
  return <div className="business-detail-intro">
    <p className={`business-detail-description ${canExpand && !expanded ? 'is-collapsed' : ''}`}>{content}</p>
    {canExpand && <button type="button" className="business-detail-more" aria-expanded={expanded} onClick={() => setExpanded(current => !current)}>{expanded ? '접기' : '더보기'}</button>}
  </div>;
}
