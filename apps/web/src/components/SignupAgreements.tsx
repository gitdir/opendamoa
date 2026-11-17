'use client';

import { useState } from 'react';
import { legalDocuments } from '../config/legalDocuments';

type AgreementKey = 'terms' | 'privacy' | 'marketing';
type Props = {
  terms: boolean;
  privacy: boolean;
  marketing: boolean;
  draftMode?: boolean;
  error?: string;
  onChange: (key: AgreementKey, checked: boolean) => void;
  onAllChange: (checked: boolean) => void;
};

const agreements: Array<{ key: AgreementKey; label: string; required: boolean; heading: string }> = [
  { key: 'terms', label: '이용약관 동의', required: true, heading: '이용약관' },
  { key: 'privacy', label: '개인정보 수집 및 이용 동의', required: true, heading: '개인정보 수집 및 이용 동의' },
  { key: 'marketing', label: '마케팅 정보 수신 동의', required: false, heading: '마케팅 정보 수신 동의' },
];

export function SignupAgreements({ terms, privacy, marketing, draftMode = false, error, onChange, onAllChange }: Props) {
  const [expanded, setExpanded] = useState<Record<AgreementKey, boolean>>({ terms: false, privacy: false, marketing: false });
  const checked = { terms, privacy, marketing };

  return <fieldset className="signup-agreements"><legend className="signup-sr-only">약관 동의</legend>
    <label className="signup-agree-all"><input type="checkbox" checked={terms && privacy && marketing} onChange={event => onAllChange(event.target.checked)} />약관에 모두 동의합니다.</label>
    {agreements.map(item => <div className="signup-agreement-item" key={item.key}>
      <div className="signup-agreement-row"><label><input id={`signup-agreement-${item.key}`} type="checkbox" checked={checked[item.key]} onChange={event => onChange(item.key, event.target.checked)} />{item.label} <span className={item.required ? 'signup-required' : 'signup-optional'}>({item.required ? '필수' : '선택'})</span></label><button type="button" aria-expanded={expanded[item.key]} aria-controls={`signup-${item.key}-panel`} onClick={() => setExpanded(current => ({ ...current, [item.key]: !current[item.key] }))}>보기 <span className={`signup-agreement-chevron ${expanded[item.key] ? 'is-expanded' : ''}`} aria-hidden="true" /></button></div>
      <div id={`signup-${item.key}-panel`} className="signup-agreement-panel" role="region" aria-label={item.heading} hidden={!expanded[item.key]}><div className="signup-agreement-panel-title">{item.heading}</div><div className="signup-agreement-panel-content">{legalDocuments[item.key] ?? `${item.heading} 문서 준비 중 · 공식 문구 미게시`}</div></div>
    </div>)}
    {error && <p className="signup-feedback is-error" role="alert">{error}</p>}
    <p className="signup-policy-note">{draftMode ? '공식 약관 미게시 · 로컬 개발 가입 테스트용 동의입니다. 운영 환경에서는 가입할 수 없습니다.' : '필수 동의 문서가 준비 중이어서 현재 회원가입을 완료할 수 없습니다.'}</p>
  </fieldset>;
}
