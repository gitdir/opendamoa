'use client';
import { useEffect, useRef, useState } from 'react';
import { BusinessImage } from '../../components/BusinessImage';
import { safeImageUrl } from '../../lib/businessApi';

export type ManagedImage = { url?: string; file?: File; preview: string; altText: string; representative: boolean };

export function AdminBusinessImages({ images, onChange, businessIdx }: { images: ManagedImage[]; onChange: (images: ManagedImage[]) => void; businessIdx?: number }) {
  const [error, setError] = useState('');
  const previews = useRef<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { for (const url of previews.current) URL.revokeObjectURL(url); }, []);
  function add(files: FileList | null) {
    if (!files?.length) return;
    if (images.length + files.length > 5) { setError('이미지는 최대 5장까지 등록할 수 있습니다.'); return; }
    if ([...files].some(file => !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) { setError('5MB 이하 JPG, PNG, WEBP 이미지만 등록할 수 있습니다.'); return; }
    setError('');
    onChange([...images, ...[...files].map((file, index) => { const preview=URL.createObjectURL(file); previews.current.push(preview); return { file, preview, altText:file.name, representative:images.length === 0 && index === 0 }; })]);
  }
  return <fieldset className="admin-business-images"><legend>업체 이미지 (최대 5장)</legend>
    <div className="admin-business-image-grid">{images.map((image, index) => <div className="admin-business-image-item" key={image.url ?? image.preview}>
      <BusinessImage className="admin-business-image-preview" url={image.file ? image.preview : image.url?.startsWith('/business-images/') && businessIdx ? `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/admin/businesses/${businessIdx}/images/preview?url=${encodeURIComponent(image.url)}` : safeImageUrl(image.url)} alt={image.altText} />
      {image.representative && <span className="admin-business-image-badge">대표이미지</span>}
      <div className="admin-business-image-actions"><button type="button" className={image.representative ? 'is-representative' : undefined} disabled={image.representative} onClick={() => onChange(images.map((item, position) => ({ ...item, representative:position === index })))}>{image.representative ? '대표이미지' : '대표이미지 선택'}</button><button type="button" className="admin-business-image-remove" onClick={() => { const next=images.filter((_,position) => position !== index); if (image.representative && next.length) next[0] = { ...next[0], representative:true }; onChange(next); }}>삭제</button></div>
    </div>)}{images.length < 5 && <label className="admin-business-image-add is-clickable" role="button" tabIndex={0} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fileInput.current?.click(); } }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8" cy="9" r="1.5" /><path d="m4 17 5-5 4 4 3-3 4 4M12 2v5m-2.5-2.5h5" /></svg><span>+ 이미지 추가</span>
      <input ref={fileInput} className="admin-business-image-input" type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="업체 이미지 추가" onChange={event => { add(event.target.files); event.target.value=''; }} />
    </label>}</div>
    {error && <p role="alert" className="admin-message">{error}</p>}
  </fieldset>;
}
