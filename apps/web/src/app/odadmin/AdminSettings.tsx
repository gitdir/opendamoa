'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AdminRegionOrder } from './AdminRegionOrder';
import { RichTextEditor } from '../../components/RichTextEditor';
import type { SunEditorInstance } from '@suneditor/suneditor-react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Settings = {
  siteName: string; defaultTitle: string; titleSuffix: string; description: string; keywords: string | null;
  canonicalUrl: string | null; allowIndexing: number; ogSiteName: string | null; ogTitle: string | null;
  ogDescription: string | null; ogImageUrl: string | null; faviconUrl: string | null;
  appleTouchIconUrl: string | null; androidIcon192Url: string | null; androidIcon512Url: string | null; maskableIconUrl: string | null;
  extraMeta: string | null; headCode: string | null; bodyStartCode: string | null; bodyEndCode: string | null;
  businessCompanyName: string | null; businessRepresentativeName: string | null; businessRegistrationNumber: string | null;
  mailOrderBusinessNumber: string | null;
  businessAddress: string | null; businessContact: string | null; businessEmail: string | null;
  tossPosLeadNotificationEmails: string | null;
  privacyPolicy: string | null; termsOfService: string | null;
  privacyPolicyFormat: 'text' | 'html'; termsOfServiceFormat: 'text' | 'html';
  marketingConsent: string | null; marketingConsentFormat: 'text' | 'html'; marketingConsentPublished: number;
};
const textFields = ['siteName','defaultTitle','titleSuffix','description','keywords','canonicalUrl','ogSiteName','ogTitle','ogDescription','extraMeta','headCode','bodyStartCode','bodyEndCode','businessCompanyName','businessRepresentativeName','businessRegistrationNumber','mailOrderBusinessNumber','businessAddress','businessContact','businessEmail','tossPosLeadNotificationEmails'] as const;
function editorValue(content: string | null, format: 'text' | 'html') {
  if (!content || format === 'html') return content ?? '';
  const escaped = content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return escaped.split(/\n{2,}/).map(paragraph => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`).join('');
}

function AssetField({ label, hint, existing, selected, onSelect, removed, onRemove, accept }: { label: string; hint: string; existing: string | null; selected: File | null; onSelect: (file: File | null) => void; removed: boolean; onRemove: () => void; accept: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!selected) { setPreview(null); return; }
    const url = URL.createObjectURL(selected);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);
  const image = preview ?? (!removed && existing ? `${api}${existing}` : null);
  return <div className="admin-settings-asset"><strong>{label}</strong><p>{hint}</p><div className="admin-settings-asset-row">{image ? <img src={image} alt={`${label} 미리보기`} /> : <span className="admin-settings-asset-empty">등록된 이미지 없음</span>}<div><label className="admin-settings-pick">파일 선택<input type="file" accept={accept} onChange={event => { onSelect(event.target.files?.[0] ?? null); event.target.value = ''; }} /></label>{image && <button type="button" className="admin-settings-remove" onClick={onRemove}>삭제</button>}{selected && <small>{selected.name} · 저장 시 적용</small>}</div></div></div>;
}

export function AdminSettings({ children }: { children?: ReactNode }) {
  const [tab, setTab] = useState<'basic' | 'legal'>('basic');
  const [form, setForm] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [ogFile, setOgFile] = useState<File | null>(null);
  const [faviconFile, setFaviconFile] = useState<File | null>(null);
  const [appleIconFile, setAppleIconFile] = useState<File | null>(null);
  const [android192File, setAndroid192File] = useState<File | null>(null);
  const [android512File, setAndroid512File] = useState<File | null>(null);
  const [maskableFile, setMaskableFile] = useState<File | null>(null);
  const [removeOgImage, setRemoveOgImage] = useState(false);
  const [removeFavicon, setRemoveFavicon] = useState(false);
  const [removeAppleIcon, setRemoveAppleIcon] = useState(false);
  const [removeAndroidIcon192, setRemoveAndroidIcon192] = useState(false);
  const [removeAndroidIcon512, setRemoveAndroidIcon512] = useState(false);
  const [removeMaskableIcon, setRemoveMaskableIcon] = useState(false);
  const [legalSaving, setLegalSaving] = useState<'privacy' | 'terms' | 'marketing' | null>(null);
  const [legalFeedback, setLegalFeedback] = useState<Record<string, { text: string; error: boolean }>>({});
  const privacyEditorRef = useRef<SunEditorInstance>(null);
  const termsEditorRef = useRef<SunEditorInstance>(null);
  const marketingEditorRef = useRef<SunEditorInstance>(null);

  useEffect(() => {
    fetch(`${api}/admin/settings`, { credentials: 'include', cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error('설정을 불러오지 못했습니다.'); return response.json() as Promise<Settings>; })
      .then(settings => setForm({ ...settings, privacyPolicy: editorValue(settings.privacyPolicy, settings.privacyPolicyFormat), termsOfService: editorValue(settings.termsOfService, settings.termsOfServiceFormat), marketingConsent: editorValue(settings.marketingConsent, settings.marketingConsentFormat) })).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, []);

  const setText = (key: typeof textFields[number], value: string) => setForm(current => current ? { ...current, [key]: value } : current);
  const field = (key: typeof textFields[number], label: string, multiline = false, rows = 3, maxLength?: number) => <label className="admin-settings-field">{label}{multiline ? <textarea rows={rows} value={form?.[key] ?? ''} onChange={event => setText(key, event.target.value)} /> : <input maxLength={maxLength} value={form?.[key] ?? ''} onChange={event => setText(key, event.target.value)} />}</label>;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;
    setSaving(true); setMessage(''); setError('');
    try {
      const body = new FormData();
      const settings: Record<string, string | boolean> = {};
      for (const key of textFields) settings[key] = form[key] ?? '';
      settings.allowIndexing = Boolean(form.allowIndexing);
      settings.removeOgImage = removeOgImage;
      settings.removeFavicon = removeFavicon;
      settings.removeAppleIcon = removeAppleIcon;
      settings.removeAndroidIcon192 = removeAndroidIcon192;
      settings.removeAndroidIcon512 = removeAndroidIcon512;
      settings.removeMaskableIcon = removeMaskableIcon;
      body.set('settings', JSON.stringify(settings));
      if (ogFile) body.set('ogImage', ogFile);
      if (faviconFile) body.set('favicon', faviconFile);
      if (appleIconFile) body.set('appleIcon', appleIconFile);
      if (android192File) body.set('androidIcon192', android192File);
      if (android512File) body.set('androidIcon512', android512File);
      if (maskableFile) body.set('maskableIcon', maskableFile);
      const response = await fetch(`${api}/admin/settings`, { method: 'PUT', credentials: 'include', body });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : '설정을 저장하지 못했습니다.');
      setForm(current => current ? { ...(result as Settings), privacyPolicy: current.privacyPolicy, termsOfService: current.termsOfService, marketingConsent: current.marketingConsent, marketingConsentPublished: current.marketingConsentPublished } : result as Settings); setOgFile(null); setFaviconFile(null); setAppleIconFile(null); setAndroid192File(null); setAndroid512File(null); setMaskableFile(null);
      setRemoveOgImage(false); setRemoveFavicon(false); setRemoveAppleIcon(false); setRemoveAndroidIcon192(false); setRemoveAndroidIcon512(false); setRemoveMaskableIcon(false);
      window.alert('설정을 저장했습니다. 공개 페이지를 새로 열면 변경 사항이 반영됩니다.');
    } catch (err) { setError(err instanceof Error ? err.message : '설정을 저장하지 못했습니다.'); }
    finally { setSaving(false); }
  }

  async function saveLegal(kind: 'privacy' | 'terms' | 'marketing') {
    if (!form || legalSaving) return;
    const key = kind === 'privacy' ? 'privacyPolicy' : kind === 'terms' ? 'termsOfService' : 'marketingConsent';
    const editor = kind === 'privacy' ? privacyEditorRef : kind === 'terms' ? termsEditorRef : marketingEditorRef;
    const content = editor.current?.$.html.get() ?? form[key] ?? '';
    setLegalSaving(kind); setLegalFeedback(current => ({ ...current, [kind]: { text: '', error: false } }));
    try {
      const response = await fetch(`${api}/admin/settings/legal/${kind}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, ...(kind === 'marketing' ? { published: Boolean(form.marketingConsentPublished) } : {}) }) });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : '약관을 저장하지 못했습니다.');
      setForm(current => current ? { ...current, [key]: result.content, ...(kind === 'marketing' ? { marketingConsentPublished: Number(result.published) } : {}) } : current);
      setLegalFeedback(current => ({ ...current, [kind]: { text: '저장했습니다.', error: false } }));
      window.alert('약관을 저장했습니다.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '약관을 저장하지 못했습니다.';
      setLegalFeedback(current => ({ ...current, [kind]: { text: message, error: true } }));
      window.alert(message);
    } finally { setLegalSaving(null); }
  }

  const legalSection = (kind: 'privacy' | 'terms' | 'marketing', label: string, key: 'privacyPolicy' | 'termsOfService' | 'marketingConsent') => <div className="admin-settings-legal-document" key={kind}><div className="admin-settings-field"><strong>{label}</strong><RichTextEditor editorRef={kind === 'privacy' ? privacyEditorRef : kind === 'terms' ? termsEditorRef : marketingEditorRef} value={form?.[key] ?? ''} onChange={value => setForm(current => current ? { ...current, [key]: value } : current)} /></div>{kind === 'marketing' && <label className="admin-settings-check"><input type="checkbox" checked={Boolean(form?.marketingConsentPublished)} onChange={event => setForm(current => current ? { ...current, marketingConsentPublished: Number(event.target.checked) } : current)} />게시하기</label>}<div className="admin-settings-legal-actions"><button type="button" className="admin-primary" disabled={legalSaving !== null} onClick={() => void saveLegal(kind)}>{legalSaving === kind ? '저장 중…' : `${label} 저장`}</button>{legalFeedback[kind]?.text && <span className={legalFeedback[kind].error ? 'is-error' : ''} role={legalFeedback[kind].error ? 'alert' : 'status'}>{legalFeedback[kind].text}</span>}</div></div>;

  return <section className="admin-settings"><h2>환경 설정</h2><div className="admin-settings-tabs" role="tablist" aria-label="환경 설정"><button type="button" role="tab" aria-selected={tab === 'basic'} className={`admin-settings-tab${tab === 'basic' ? ' is-active' : ''}`} onClick={() => setTab('basic')}>기본정보</button><button type="button" role="tab" aria-selected={tab === 'legal'} className={`admin-settings-tab${tab === 'legal' ? ' is-active' : ''}`} onClick={() => setTab('legal')}>약관관리</button></div>{loading ? <p>설정을 불러오는 중입니다.</p> : !form ? <p role="alert">{error}</p> : tab === 'basic' && <form onSubmit={save}>
    <fieldset><legend>기본 SEO 설정</legend><div className="admin-settings-grid">{field('siteName','사이트명')}{field('defaultTitle','기본 페이지 제목')}{field('titleSuffix','페이지 제목 접미사')}{field('canonicalUrl','사이트 대표 URL')}</div>{field('description','기본 메타 설명',true,2)}{field('keywords','기본 키워드 (쉼표로 구분)')}<label className="admin-settings-check"><input type="checkbox" checked={Boolean(form.allowIndexing)} onChange={event => setForm({ ...form, allowIndexing: Number(event.target.checked) })} />검색엔진 색인 허용 (index/follow)</label></fieldset>
    <fieldset><legend>OG / SNS 공유 설정</legend><div className="admin-settings-grid">{field('ogSiteName','OG 사이트명')}{field('ogTitle','기본 OG 제목')}</div>{field('ogDescription','기본 OG 설명',true,2)}<AssetField label="기본 OG 공유 이미지" hint="권장 크기 1200×630 · JPG, PNG, WEBP · 최대 5MB" existing={form.ogImageUrl} selected={ogFile} onSelect={file => { setOgFile(file); if (file) setRemoveOgImage(false); }} removed={removeOgImage} onRemove={() => { setOgFile(null); setRemoveOgImage(true); }} accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" /><p className="admin-settings-hint">X/Twitter 공유 카드는 summary_large_image를 사용합니다.</p></fieldset>
    <fieldset><legend>파비콘 · 홈 화면 아이콘</legend><div className="admin-settings-icon-grid">
      <AssetField label="사이트 아이콘" hint="48×48 권장 또는 다중 크기 ICO · ICO, PNG · 최대 1MB" existing={form.faviconUrl} selected={faviconFile} onSelect={file => { setFaviconFile(file); if (file) setRemoveFavicon(false); }} removed={removeFavicon} onRemove={() => { setFaviconFile(null); setRemoveFavicon(true); }} accept=".ico,.png,image/x-icon,image/png" />
      <AssetField label="Apple Touch Icon" hint="180×180 · PNG · 최대 2MB" existing={form.appleTouchIconUrl} selected={appleIconFile} onSelect={file => { setAppleIconFile(file); if (file) setRemoveAppleIcon(false); }} removed={removeAppleIcon} onRemove={() => { setAppleIconFile(null); setRemoveAppleIcon(true); }} accept=".png,image/png" />
      <AssetField label="Android/PWA 아이콘" hint="192×192 · PNG · 최대 2MB" existing={form.androidIcon192Url} selected={android192File} onSelect={file => { setAndroid192File(file); if (file) setRemoveAndroidIcon192(false); }} removed={removeAndroidIcon192} onRemove={() => { setAndroid192File(null); setRemoveAndroidIcon192(true); }} accept=".png,image/png" />
      <AssetField label="Android/PWA 고해상도" hint="512×512 · PNG · 최대 2MB" existing={form.androidIcon512Url} selected={android512File} onSelect={file => { setAndroid512File(file); if (file) setRemoveAndroidIcon512(false); }} removed={removeAndroidIcon512} onRemove={() => { setAndroid512File(null); setRemoveAndroidIcon512(true); }} accept=".png,image/png" />
      <AssetField label="마스커블 아이콘 (선택)" hint="512×512 · PNG · 최대 2MB" existing={form.maskableIconUrl} selected={maskableFile} onSelect={file => { setMaskableFile(file); if (file) setRemoveMaskableIcon(false); }} removed={removeMaskableIcon} onRemove={() => { setMaskableFile(null); setRemoveMaskableIcon(true); }} accept=".png,image/png" />
    </div></fieldset>
    <fieldset><legend>푸터 사업자 정보</legend><p className="admin-settings-hint">사이트 하단에 표시되는 사업자 정보를 관리합니다.</p><div className="admin-settings-grid">{field('businessCompanyName','상호')}{field('businessRepresentativeName','대표자')}{field('businessRegistrationNumber','사업자등록번호')}{field('mailOrderBusinessNumber','통신판매업 신고번호',false,3,100)}{field('businessAddress','주소')}{field('businessContact','연락처')}{field('businessEmail','이메일')}</div></fieldset>
    <fieldset><legend>BD 등록 알림</legend><p className="admin-settings-hint">토스 POS 상담 신청이 새로 접수되면 등록된 주소로 알림 메일을 보냅니다. 여러 이메일은 쉼표로 구분해 입력하세요.</p>{field('tossPosLeadNotificationEmails','알림 이메일')}</fieldset>
    <fieldset><legend>추가 메타태그</legend>{field('extraMeta','검증용 meta 태그 (name, content 속성만 허용)',true,5)}</fieldset>
    <fieldset><legend>공통 스크립트</legend><p className="admin-settings-warning">이 코드는 공개 웹사이트에서 실행됩니다. 신뢰할 수 있는 분석·검증 코드만 등록하세요.</p>{field('headCode','HEAD 내부 코드',true,6)}{field('bodyStartCode','BODY 시작 부분 코드',true,6)}{field('bodyEndCode','BODY 종료 직전 코드',true,6)}</fieldset>
    {error && <p role="alert" className="admin-settings-error">{error}</p>}{message && <p role="status" className="admin-settings-success">{message}</p>}
    <div className="admin-settings-actions"><button type="submit" className="admin-primary" disabled={saving}>{saving ? '저장 중…' : '저장'}</button></div>
  </form>}{!loading && form && tab === 'legal' && <fieldset className="admin-settings-legal"><legend>약관 관리</legend><p className="admin-settings-hint">각 문서는 별도로 저장됩니다.</p>{legalSection('terms', '이용약관', 'termsOfService')}{legalSection('privacy', '개인정보 수집 및 이용 동의', 'privacyPolicy')}{legalSection('marketing', '마케팅 정보 수신 동의', 'marketingConsent')}</fieldset>}{!loading && form && tab === 'basic' && <><AdminRegionOrder />{children}</>}</section>;
}
