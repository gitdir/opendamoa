'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import './scroll-to-top.css';

export function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const updateVisibility = () => setVisible(window.scrollY > 200);
    updateVisibility();
    window.addEventListener('scroll', updateVisibility, { passive: true });
    return () => window.removeEventListener('scroll', updateVisibility);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  return <button
    type="button"
    className={`scroll-to-top${visible ? ' is-visible' : ''}${pathname === '/pages/toss-pos' ? ' is-above-mobile-cta' : ''}`}
    aria-label="맨 위로 이동"
    aria-hidden={!visible}
    tabIndex={visible ? 0 : -1}
    onClick={scrollToTop}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 14 7-7 7 7" /></svg>
    <span>TOP</span>
  </button>;
}
