'use client';

import { useRef, useState } from 'react';
import { BusinessImage } from './BusinessImage';

type GalleryImage = { url: string; altText: string };

function ArrowIcon({ direction }: { direction: 'left' | 'right' }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={direction === 'left' ? 'm14.5 5-7 7 7 7' : 'm9.5 5 7 7-7 7'} /></svg>;
}

export function BusinessDetailCarousel({ images, businessName }: { images: GalleryImage[]; businessName: string }) {
  const [selected, setSelected] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const multiple = images.length > 1;
  const move = (direction: number) => setSelected(current => (current + direction + images.length) % images.length);
  const image = images[selected];

  return <div className="business-detail-carousel">
    <div className="business-detail-carousel-main" tabIndex={multiple ? 0 : undefined} aria-label={multiple ? `${businessName} 사진 갤러리` : undefined}
      onKeyDown={event => { if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); } else if (event.key === 'ArrowRight') { event.preventDefault(); move(1); } }}
      onTouchStart={event => { const touch = event.touches[0]; touchStart.current = { x: touch.clientX, y: touch.clientY }; }}
      onTouchEnd={event => { const start = touchStart.current; touchStart.current = null; if (!start) return; const touch = event.changedTouches[0]; const dx = touch.clientX - start.x; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(touch.clientY - start.y) * 1.3) move(dx < 0 ? 1 : -1); }}>
      <BusinessImage key={image?.url ?? 'empty'} url={image?.url ?? null} alt={image?.altText || businessName} className="business-detail-image" eager noImageFallback />
      {multiple && <><button type="button" className="business-carousel-arrow is-previous" aria-label="이전 사진" onClick={() => move(-1)}><ArrowIcon direction="left" /></button><button type="button" className="business-carousel-arrow is-next" aria-label="다음 사진" onClick={() => move(1)}><ArrowIcon direction="right" /></button></>}
    </div>
    {multiple && <div className="business-carousel-thumbnails" aria-label="업체 사진 선택">{images.map((item, index) => <button type="button" key={item.url} className={`business-carousel-thumbnail${selected === index ? ' is-active' : ''}`} aria-label={`업체 사진 ${index + 1} 보기`} aria-current={selected === index ? 'true' : undefined} onClick={() => setSelected(index)}><img src={item.url} alt="" loading="lazy" /></button>)}</div>}
  </div>;
}
