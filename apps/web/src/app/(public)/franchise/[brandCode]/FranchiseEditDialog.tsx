'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

export function FranchiseEditDialog({ code, homepageUrl, logoUrl }: {
  code: string; homepageUrl: string | null; logoUrl: string | null;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [homepage, setHomepage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function open() {
    setHomepage(homepageUrl ?? '');
    setFile(null);
    setError('');
    if (fileInput.current) fileInput.current.value = '';
    dialog.current?.showModal();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (file && (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setError('5MB 이하의 JPG, PNG, WEBP 로고 이미지를 선택해 주세요.');
      return;
    }
    const form = new FormData();
    form.set('homepageUrl', homepage.trim());
    if (file) form.set('logo', file);
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/admin/franchise/${code}/presentation`, {
        method: 'PUT', credentials: 'include', body: form, signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        setError(response.status === 401 || response.status === 403 ? '관리자 로그인 상태를 확인해 주세요.'
          : response.status === 400 || response.status === 413 ? '홈페이지 주소 또는 로고 형식과 크기를 확인해 주세요.'
          : '브랜드 정보를 저장하지 못했습니다.');
        return;
      }
      dialog.current?.close();
      router.refresh();
    } catch { setError('브랜드 정보를 저장하지 못했습니다.'); }
    finally { setSaving(false); }
  }

  return <>
    <button type="button" className="franchise-back" onClick={open}>수정</button>
    <dialog ref={dialog} className="franchise-edit-dialog" aria-labelledby="franchise-edit-title"
      onCancel={event => { if (saving) event.preventDefault(); }}>
      <form onSubmit={save}>
        <h2 id="franchise-edit-title">브랜드 정보 수정</h2>
        <div className="franchise-edit-field">
          <strong>로고 이미지</strong>
          <div className="franchise-edit-logo">
            {preview || logoUrl ? <img src={preview ?? logoUrl ?? undefined} alt={preview ? '교체할 로고' : '현재 로고'} /> : <span>등록된 로고 없음</span>}
            <div>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={saving}
                onChange={event => setFile(event.target.files?.[0] ?? null)} />
              <button type="button" className="franchise-back" onClick={() => fileInput.current?.click()} disabled={saving}>이미지 선택</button>
              {file && <small>{file.name} · 저장 시 적용</small>}
              <small>JPG, PNG, WEBP · 최대 5MB</small>
            </div>
          </div>
        </div>
        <label className="franchise-edit-field">홈페이지 주소
          <input type="url" value={homepage} onChange={event => setHomepage(event.target.value)} maxLength={2048}
            placeholder="https://example.com" disabled={saving} />
          <small>비워두면 공공데이터에 등록된 홈페이지를 표시합니다.</small>
        </label>
        {error && <p role="alert" className="franchise-edit-error">{error}</p>}
        <div className="franchise-edit-actions">
          <button type="button" className="franchise-back" onClick={() => dialog.current?.close()} disabled={saving}>취소</button>
          <button type="submit" className="franchise-back franchise-edit-save" disabled={saving}>{saving ? '저장 중…' : '저장'}</button>
        </div>
      </form>
    </dialog>
  </>;
}
