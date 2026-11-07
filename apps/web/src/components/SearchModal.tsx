'use client';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';

export function SearchModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [keyword, setKeyword] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  // 모달 내부에서 Tab 순환을 유지해 배경 조작을 막는다.
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
    if (event.key !== 'Tab') return;
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = keyword.trim();
    if (!query) { setError(true); inputRef.current?.focus(); return; }
    onClose();
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  return createPortal(<div className="search-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="search-modal" onKeyDown={handleKeyDown}>
      <div className="search-modal-heading"><h2 id={titleId} className="search-modal-title">업체 검색</h2><button type="button" className="search-close" aria-label="검색 닫기" onClick={onClose}>×</button></div>
      <form onSubmit={submit}><div className="search-form"><input ref={inputRef} className="search-input" type="search" value={keyword} onChange={event => { setKeyword(event.target.value); setError(false); }} placeholder="업체명, 서비스, 지역을 검색하세요" aria-label="검색어" aria-invalid={error} aria-describedby={error ? `${titleId}-error` : undefined} /><button type="submit" className="search-submit">검색</button></div>{error && <p id={`${titleId}-error`} className="search-error">검색어를 입력해 주세요.</p>}</form>
    </div>
  </div>, document.body);
}
