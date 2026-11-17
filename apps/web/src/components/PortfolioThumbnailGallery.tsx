import Link from 'next/link';
import { safeImageUrl } from '../lib/businessApi';
import './portfolio-thumbnail-gallery.css';

export type PortfolioThumbnail = { publicCode: string; title: string; imageUrl: string | null };

export function PortfolioThumbnailGallery({ id, heading, category, items }: { id?: string; heading: string; category: 'signs' | 'pos'; items: PortfolioThumbnail[] }) {
  if (!items.length) return null;
  return <section id={id} className="business-detail-section portfolio-thumbnail-section">
    <h2>{heading}</h2>
    <div className="portfolio-thumbnail-grid">{items.map(item => <Link className="portfolio-thumbnail" key={item.publicCode} href={`/${category}/portfolio/${encodeURIComponent(item.publicCode)}`} aria-label={`${item.title} 포트폴리오 상세보기`}>
      {safeImageUrl(item.imageUrl) ? <img src={safeImageUrl(item.imageUrl)!} alt={item.title} /> : <span role="img" aria-label="대표 이미지 준비 중">이미지 준비 중</span>}
    </Link>)}</div>
  </section>;
}
