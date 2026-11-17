'use client';

import Link from 'next/link';
import { useState } from 'react';

export function BusinessImage({ url, alt, className, imageClassName = 'business-photo', eager = false, href }: { url: string | null; alt: string; className: string; imageClassName?: string; eager?: boolean; href?: string }) {
  const [failed, setFailed] = useState(false);
  const content = url && !failed ? <img src={url} alt={alt} className={imageClassName} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} /> : <span role="img" aria-label={`${alt} 이미지 준비 중`}>이미지 준비 중</span>;
  return href ? <Link href={href} className={className} aria-label={`${alt} 상세보기`}>{content}</Link> : <div className={className}>{content}</div>;
}
