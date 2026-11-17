'use client';

import Link from 'next/link';

export function TossPosPromoBanner() {
  return (
    <Link className="toss-pos-promo-banner" href="/pages/toss-pos">
      <span className="toss-pos-promo-content">
        <span className="toss-pos-promo-badge">SPECIAL</span>
        <span className="toss-pos-promo-audience">토스 프론트, POS 신규 설치 고객 대상</span>
        <span className="toss-pos-promo-benefit">랜딩 홈페이지 제작비 0원 + 서버 운영비 12개월 지원!</span>
      </span>
    </Link>
  );
}
