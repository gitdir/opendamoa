'use client';

import { useEffect, useRef } from 'react';
import { tossPosLandingMarkup } from './toss-pos-landing-markup';
import './toss-pos-landing.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function TossPosLanding({ markup = tossPosLandingMarkup, onSuccess }: { markup?: string; onSuccess?: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    const container = root.current;
    const form = container?.querySelector<HTMLFormElement>('form');
    const history = form?.querySelector<HTMLSelectElement>('[name="history"]');
    const button = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
    const status = form?.querySelector<HTMLElement>('.odt-form-status');
    if (!form || !history || !button || !status) return;
    const eligibilityFields = form.querySelector<HTMLElement>('.eligibility-fields');

    const numericInputs = [
      { input: form.querySelector<HTMLInputElement>('[name="businessNumber"]'), limit: 10 },
      { input: form.querySelector<HTMLInputElement>('[name="phone"]'), limit: 11 },
    ];
    const cleanDigits = (input: HTMLInputElement, limit: number) => {
      const digits = input.value.replace(/[^0-9]/g, '').slice(0, limit);
      if (input.value !== digits) input.value = digits;
    };
    const numericCleanup = numericInputs.flatMap(({ input, limit }) => {
      if (!input) return [];
      const onInput = () => cleanDigits(input, limit);
      const onPaste = (event: ClipboardEvent) => {
        if (!event.clipboardData) return;
        event.preventDefault();
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        const pasted = event.clipboardData.getData('text').replace(/[^0-9]/g, '');
        input.value = (input.value.slice(0, start) + pasted + input.value.slice(end)).replace(/[^0-9]/g, '').slice(0, limit);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      input.addEventListener('input', onInput);
      input.addEventListener('paste', onPaste);
      return [() => { input.removeEventListener('input', onInput); input.removeEventListener('paste', onPaste); }];
    });

    const navigate = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#odt-"]');
      const hash = link?.getAttribute('href');
      if (!hash || !/^#odt-[a-z-]+$/.test(hash)) return;
      const target = container?.querySelector<HTMLElement>(hash);
      if (!target) return;
      event.preventDefault();
      window.history.pushState(null, '', hash);
      target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    };
    container?.addEventListener('click', navigate);

    let submitting = false;
    let requestId: string | null = null;
    const value = (name: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value.trim() ?? '';
    const notice = (message: string, state: 'success' | 'error') => {
      status.hidden = false;
      status.textContent = message;
      status.dataset.state = state;
      status.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const eligibility = () => {
      const experienced = history.value === '과거 또는 현재 가입 이력 있음';
      if (eligibilityFields) {
        eligibilityFields.hidden = experienced;
        eligibilityFields.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea').forEach(field => {
          field.disabled = experienced;
        });
      }
      button.disabled = experienced || submitting;
      if (experienced) notice('현재 이벤트는 토스포스 이용경험이 없는 매장만 신청이 가능합니다.', 'error');
      else if (status.dataset.state === 'error') status.hidden = true;
    };
    const submit = async (event: SubmitEvent) => {
      event.preventDefault();
      if (submitting) return;
      status.hidden = true;
      if (!form.checkValidity()) {
        window.alert('필수 입력 항목과 동의 여부를 확인해 주세요.');
        form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(':invalid')?.focus();
        return;
      }
      if (history.value === '과거 또는 현재 가입 이력 있음') {
        window.alert('현재 이벤트는 토스포스 이용경험이 없는 매장만 신청이 가능합니다.');
        return;
      }
      const businessNumber = form.querySelector<HTMLInputElement>('[name="businessNumber"]');
      if (businessNumber) {
        cleanDigits(businessNumber, 10);
        if (!/^[0-9]{10}$/.test(businessNumber.value)) {
          window.alert('사업자등록번호는 숫자 10자리로 입력해 주세요.');
          businessNumber.focus();
          return;
        }
      }
      const mobilePhone = value('phone').replace(/\D/g, '');
      if (!/^[0-9]{10,11}$/.test(mobilePhone) || !/^01[016789]\d{7,8}$/.test(mobilePhone)) {
        window.alert('올바른 휴대전화번호를 입력해 주세요.');
        form.querySelector<HTMLInputElement>('[name="phone"]')?.focus();
        return;
      }
      submitting = true;
      button.disabled = true;
      button.textContent = '접수 중…';
      try {
        requestId ??= crypto.randomUUID();
        const response = await fetch(`${api}/toss-pos/consultations/landing`, {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId, stage:value('stage'), history:history.value, businessNumber:businessNumber?.value,
            industry:value('industry'), contact:value('contact'), phone:mobilePhone, memo:value('memo'),
            privacyConsent:form.querySelector<HTMLInputElement>('[name="privacyConsent"]')?.checked === true,
            thirdPartyConsent:form.querySelector<HTMLInputElement>('[name="thirdPartyConsent"]')?.checked === true,
          }),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(typeof result?.message === 'string' && /^[^<>]{1,150}$/.test(result.message)
            ? result.message : '상담 신청을 접수하지 못했습니다. 다시 시도해 주세요.');
        }
        form.reset();
        requestId = null;
        window.alert('상담 신청이 접수되었습니다.');
        onSuccessRef.current?.();
      } catch (error) {
        const message = error instanceof Error && /[가-힣]/.test(error.message) && /^[^<>]{1,150}$/.test(error.message)
          ? error.message : '상담 신청을 접수하지 못했습니다. 다시 시도해 주세요.';
        window.alert(message);
      } finally {
        submitting = false;
        button.textContent = '상담 신청하기  →';
        button.disabled = history.value === '과거 또는 현재 가입 이력 있음';
      }
    };
    history.addEventListener('change', eligibility);
    form.addEventListener('submit', submit);
    eligibility();
    return () => { numericCleanup.forEach(cleanup => cleanup()); container?.removeEventListener('click', navigate); history.removeEventListener('change', eligibility); form.removeEventListener('submit', submit); };
  }, []);

  return <div ref={root} className="odtoss-landing" dangerouslySetInnerHTML={{ __html: markup }} />;
}
