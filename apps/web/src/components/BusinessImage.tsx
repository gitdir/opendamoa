'use client';

import { useState } from 'react';

export function BusinessImage({ url, alt, className, imageClassName = 'business-photo', eager = false }: { url: string | null; alt: string; className: string; imageClassName?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  return <div className={className}>
    {url && !failed ? <img src={url} alt={alt} className={imageClassName} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} /> : <span role="img" aria-label={`${alt} 이미지 준비 중`}>이미지 준비 중</span>}
  </div>;
}
