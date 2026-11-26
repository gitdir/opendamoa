'use client';

import { useEffect, useRef, useState } from 'react';
import 'suneditor/css/contents';

type AgreementKey = 'terms' | 'privacy' | 'marketing';
export type SignupConsentVersions = Record<AgreementKey, string | null> & { termsRevision?: string; privacyRevision?: string };
type Document = { content: string | null; format: 'text' | 'html'; published: boolean; version: string | null; revision?: string };
type Props = {
  terms: boolean; privacy: boolean; marketing: boolean; draftMode?: boolean; error?: string;
  onChange: (key: AgreementKey, checked: boolean) => void;
  onAllChange: (checked: boolean) => void;
  onDocumentsChange?: (versions: SignupConsentVersions) => void;
};

const agreements: Array<{ key: AgreementKey; label: string; required: boolean; heading: string }> = [
  { key: 'terms', label: '이용약관 동의', required: true, heading: '이용약관' },
  { key: 'privacy', label: '개인정보 수집 및 이용 동의', required: true, heading: '개인정보 수집 및 이용 동의' },
  { key: 'marketing', label: '마케팅 정보 수신 동의', required: false, heading: '마케팅 정보 수신 동의' },
];
const emptyDocument: Document = { content: null, format: 'text', published: false, version: null };
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function readDocument(kind: AgreementKey, signal?: AbortSignal): Promise<Document> {
  try {
    const response = await fetch(`${api}/legal-documents/${kind}`, { cache: 'no-store', signal });
    if (!response.ok) return emptyDocument;
    const value = await response.json() as Partial<Document>;
    const published = value.published === true && typeof value.content === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value.version ?? '');
    return published ? { content: value.content!, format: value.format === 'html' ? 'html' : 'text', published: true,
      version: value.version!, revision: typeof value.revision === 'string' ? value.revision : undefined } : emptyDocument;
  } catch { return emptyDocument; }
}

export function SignupAgreements({ terms, privacy, marketing, draftMode = false, error, onChange, onAllChange, onDocumentsChange }: Props) {
  const [expanded, setExpanded] = useState<Record<AgreementKey, boolean>>({ terms: false, privacy: false, marketing: false });
  const [documents, setDocuments] = useState<Record<AgreementKey, Document>>({ terms: emptyDocument, privacy: emptyDocument, marketing: emptyDocument });
  const [loading, setLoading] = useState(true);
  const callback = useRef(onDocumentsChange);
  callback.current = onDocumentsChange;

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all(agreements.map(item => readDocument(item.key, controller.signal))).then(([terms, privacy, marketing]) => {
      if (!controller.signal.aborted) { setDocuments({ terms, privacy, marketing }); setLoading(false); }
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    callback.current?.({ terms: documents.terms.version, privacy: documents.privacy.version, marketing: documents.marketing.version,
      termsRevision: documents.terms.revision, privacyRevision: documents.privacy.revision });
  }, [documents]);

  const checked = { terms, privacy, marketing };
  const requiredReady = documents.terms.published && documents.privacy.published;
  const marketingPublished = documents.marketing.published;
  async function toggleDocument(kind: AgreementKey) {
    const opening = !expanded[kind];
    setExpanded(current => ({ ...current, [kind]: opening }));
    if (opening) {
      // 펼칠 때마다 게시 문서를 다시 읽어 관리자 변경을 반영한다.
      const document = await readDocument(kind);
      if (documents[kind].version && documents[kind].version !== document.version && checked[kind]) onChange(kind, false);
      setDocuments(current => ({ ...current, [kind]: document }));
    }
  }

  // HTML은 공개 약관 API의 sanitizeLegalHtml 검증을 통과한 게시 본문만 렌더링한다.
  return <fieldset className="signup-agreements"><legend className="signup-sr-only">약관 동의</legend>
    <label className="signup-agree-all"><input type="checkbox" checked={requiredReady && terms && privacy && (marketingPublished ? marketing : true)} disabled={!requiredReady} onChange={event => { onAllChange(event.target.checked); if (!marketingPublished) onChange('marketing', false); }} />약관에 모두 동의합니다.</label>
    {agreements.map(item => <div className="signup-agreement-item" key={item.key}>
      <div className="signup-agreement-row"><label><input id={`signup-agreement-${item.key}`} type="checkbox" checked={checked[item.key]} disabled={!documents[item.key].published} onChange={event => onChange(item.key, event.target.checked)} />{item.label} <span className={item.required ? 'signup-required' : 'signup-optional'}>({item.required ? '필수' : '선택'})</span></label><button type="button" aria-expanded={expanded[item.key]} aria-controls={`signup-${item.key}-panel`} onClick={() => void toggleDocument(item.key)}>보기 <span className={`signup-agreement-chevron ${expanded[item.key] ? 'is-expanded' : ''}`} aria-hidden="true" /></button></div>
      <div id={`signup-${item.key}-panel`} className="signup-agreement-panel" role="region" aria-label={item.heading} hidden={!expanded[item.key]}><div className="signup-agreement-panel-title">{item.heading}</div>{documents[item.key].content ? documents[item.key].format === 'html' ? <div className="signup-agreement-panel-content is-html sun-editor-editable" dangerouslySetInnerHTML={{ __html: documents[item.key].content! }} /> : <div className="signup-agreement-panel-content">{documents[item.key].content}</div> : <div className="signup-agreement-panel-content">{loading ? '문서를 불러오는 중입니다.' : '게시된 문서를 확인할 수 없습니다.'}</div>}</div>
    </div>)}
    {error && <p className="signup-feedback is-error" role="alert">{error}</p>}
    {!loading && !requiredReady && <p className="signup-policy-note" role="alert">필수 약관 문서가 게시되지 않아 현재 회원가입을 완료할 수 없습니다.</p>}
    {draftMode && requiredReady && <p className="signup-policy-note">로컬 개발 가입 테스트 설정이 적용되어 있습니다.</p>}
  </fieldset>;
}
