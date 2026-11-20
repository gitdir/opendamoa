'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { heroIndustries } from '../data/hero-industries';
import './rolling-hero.css';

const STEP_MS = 2660;
const longestIndustryLength = heroIndustries.reduce((longest, label) => Math.max(longest, Array.from(label).length), 0);
const industryWidth = `${longestIndustryLength}em`;

export function RollingHero() {
  const [index, setIndex] = useState(0);
  const count = heroIndustries.length;
  const current = count ? index % count : 0;
  const currentLabel = heroIndustries[current] ?? '';
  const measureRef = useRef<HTMLSpanElement>(null);
  const [industrySlotWidth, setIndustrySlotWidth] = useState<number | null>(null);

  useLayoutEffect(() => {
    const label = measureRef.current;
    if (!label) return;
    const measure = () => setIndustrySlotWidth(label.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    return () => observer.disconnect();
  }, [currentLabel]);

  useEffect(() => {
    if (count < 2) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => { if (timer) clearInterval(timer); timer = undefined; };
    const start = () => {
      if (!timer && !document.hidden && !reducedMotion.matches) {
        timer = setInterval(() => setIndex(previous => (previous + 1) % count), STEP_MS);
      }
    };
    const sync = () => { if (document.hidden || reducedMotion.matches) stop(); else start(); };
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', sync);
    start();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', sync);
      reducedMotion.removeEventListener('change', sync);
    };
  }, [count]);

  return <section className="rolling-hero" aria-label="오픈다모아 업종 롤링 배너">
    <p className="rolling-hero__eyebrow">어떤 매장 오픈을 준비하고 계신가요?</p>
    <div className="rolling-hero__pair">
      {count > 0 && <div className="industry-slot" style={industrySlotWidth === null ? undefined : { width: industrySlotWidth }}>
        <span ref={measureRef} className="industry-slot__measure" aria-hidden="true">{currentLabel}</span>
        <div className="industry-reel" style={{ '--industry-width': industryWidth } as CSSProperties} aria-label={`현재 업종: ${currentLabel}`}>
          {heroIndustries.map((label, position) => {
            // 가장 가까운 순환 거리를 사용해야 마지막 업종에서 첫 업종으로 자연스럽게 넘어간다.
            let distance = (position - current + count) % count;
            if (distance > count / 2) distance -= count;
            const depth = Math.abs(distance);
            const style = {
              '--y': `${distance * 61}px`,
              '--rot': `${distance * -31}deg`,
              '--scale': String(Math.max(.68, 1 - depth * .13)),
              '--opacity': depth <= 2 ? String([1, .28, .045][depth]) : '0',
              '--blur': `${depth * 1.4}px`,
            } as CSSProperties;
            return <div key={`${position}-${label}`} className={`industry-reel__item${distance === 0 ? ' is-current' : ''}`} style={style} aria-hidden="true">{label}</div>;
          })}
        </div>
      </div>}
      <h1 className="rolling-hero__brand" aria-label="오픈다모아"><span className="rolling-hero__brand-red">오픈</span><span className="rolling-hero__brand-navy">다모아</span></h1>
    </div>
    <div className="rolling-hero__accent" aria-hidden="true" />
    <p className="rolling-hero__subtitle">매장 오픈에 필요한 업체와 정보를, 한곳에서 만나보세요.</p>
  </section>;
}
