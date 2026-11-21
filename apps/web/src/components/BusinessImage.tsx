'use client';

import Link from 'next/link';
import { useState } from 'react';

export function BusinessImage({ url, alt, className, imageClassName = 'business-photo', eager = false, href, noImageFallback = false }: { url: string | null; alt: string; className: string; imageClassName?: string; eager?: boolean; href?: string; noImageFallback?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageUrl = url?.trim() || null;
  const content = imageUrl && failedUrl !== imageUrl
    ? <img src={imageUrl} alt={alt} className={imageClassName} loading={eager ? 'eager' : 'lazy'} onError={() => setFailedUrl(imageUrl)} />
    : noImageFallback
      ? <img src="/images/icon-noimage.png" alt={`${alt} 대표 이미지 없음`} className={imageClassName} style={{ objectFit: 'contain', opacity: 0.6 }} />
      : <span role="img" aria-label={`${alt} 이미지 준비 중`}>이미지 준비 중</span>;
  return href ? <Link href={href} className={className} aria-label={`${alt} 상세보기`}>{content}</Link> : <div className={className}>{content}</div>;
}
