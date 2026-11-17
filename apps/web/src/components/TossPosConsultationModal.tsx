'use client';

import { useEffect, useRef, useState } from 'react';
import { TossPosLanding } from './TossPosLanding';
import './toss-pos-consultation-modal.css';

type Props = { formMarkup: string; landingCss: string };

// 랜딩 폼과 동일한 접수 핸들러를 사용하므로 다른 화면에서도 별도 API 구현 없이 재사용할 수 있습니다.
export function TossPosConsultationModal({ formMarkup, landingCss }: Props) {
  const [open, setOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const show = () => setOpen(true);
    const onTrigger = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-toss-pos-consultation-open]')) {
        event.preventDefault();
        show();
      }
    };
    document.addEventListener('click', onTrigger);
    window.addEventListener('open-toss-pos-consultation', show);
    return () => { document.removeEventListener('click', onTrigger); window.removeEventListener('open-toss-pos-consultation', show); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); return; }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialog.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary') ?? [])
        .filter(element => element.getClientRects().length > 0);
      if (!focusable.length) { event.preventDefault(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.current?.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.current?.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); document.body.style.overflow = previousOverflow; previousFocus?.focus(); };
  }, [open]);

  if (!open) return null;
  return <div className="toss-consult-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
    <section ref={dialog} className="toss-consult-modal" role="dialog" aria-modal="true" aria-label="토스 POS · 홈페이지 무료 혜택 상담 신청">
      <button ref={closeButton} type="button" className="toss-consult-modal-close" aria-label="닫기" onClick={() => setOpen(false)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg></button>
      <style dangerouslySetInnerHTML={{ __html: landingCss }} />
      <TossPosLanding markup={formMarkup} onSuccess={() => setOpen(false)} />
    </section>
  </div>;
}
