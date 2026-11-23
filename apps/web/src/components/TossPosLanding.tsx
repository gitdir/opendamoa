'use client';

import { useEffect, useRef } from 'react';
import { submitTossPosLead, validateTossPosLead, type TossPosLeadField, type TossPosLeadValues } from '../lib/tossPosLeadValidation';
import './toss-pos-landing.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function TossPosLanding({ markup, onSuccess }: { markup: string; onSuccess?: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    const container = root.current;
    const form = container?.querySelector<HTMLFormElement>('form');
    const history = form?.querySelector<HTMLSelectElement>('[name="history"]');
    const button = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
    const status = form?.querySelector<HTMLElement>('.odt-form-status:not(.odt-eligibility-notice)');
    if (!form || !history || !button || !status) return;
    const eligibilityFields = form.querySelector<HTMLElement>('.eligibility-fields');
    const eligibilityNotice = form.querySelector<HTMLElement>('.odt-eligibility-notice');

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
    const originalButtonText = button.textContent;
    const value = (name: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value.trim() ?? '';
    const notice = (message: string, state: 'success' | 'error') => {
      status.hidden = false;
      status.textContent = message;
      status.dataset.state = state;
      status.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const clearFieldError = (element: HTMLElement) => {
      const error = form.querySelector<HTMLElement>(`#${element.id}-error`);
      error?.remove();
      element.removeAttribute('aria-invalid');
      const describedBy = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(id => id && id !== error?.id);
      if (describedBy.length) element.setAttribute('aria-describedby', describedBy.join(' '));
      else element.removeAttribute('aria-describedby');
    };
    const clearErrors = () => form.querySelectorAll<HTMLElement>('[aria-invalid="true"]').forEach(clearFieldError);
    const onFieldChange = (event: Event) => {
      if (event.target instanceof HTMLElement) clearFieldError(event.target);
      if (!form.querySelector('[aria-invalid="true"]')) status.hidden = true;
    };
    const formValues = (): TossPosLeadValues => ({
      stage: value('stage'), history: history.value, businessNumber: value('businessNumber').replace(/\D/g, ''),
      industry: value('industry'), contact: value('contact'), phone: value('phone').replace(/\D/g, ''), memo: value('memo'),
      privacyConsent: form.querySelector<HTMLInputElement>('[name="privacyConsent"]')?.checked === true,
      thirdPartyConsent: form.querySelector<HTMLInputElement>('[name="thirdPartyConsent"]')?.checked === true,
    });
    const showErrors = (errors: ReturnType<typeof validateTossPosLead>) => {
      clearErrors();
      let first: HTMLElement | null = null;
      for (const [name, message] of Object.entries(errors) as [TossPosLeadField, string][]) {
        const input = form.querySelector<HTMLElement>(`[name="${name}"]`);
        if (!input) continue;
        first ??= input;
        input.setAttribute('aria-invalid', 'true');
        const id = `${input.id}-error`;
        input.setAttribute('aria-describedby', `${input.getAttribute('aria-describedby') ?? ''} ${id}`.trim());
        const error = document.createElement('small');
        error.id = id;
        error.className = 'odt-field-error';
        error.textContent = message;
        (input.closest('.field, .privacy-policy-item') ?? input.parentElement)?.append(error);
      }
      status.setAttribute('role', 'alert');
      notice('입력 내용을 확인해 주세요. 표시된 항목을 수정한 뒤 다시 신청할 수 있습니다.', 'error');
      first?.focus();
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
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
      // 자격 안내는 일반 입력·제출 오류와 별도로 표시해 다른 필드를 변경해도 유지한다.
      if (eligibilityNotice) {
        eligibilityNotice.hidden = !experienced;
        if (experienced) history.setAttribute('aria-describedby', eligibilityNotice.id);
        else history.removeAttribute('aria-describedby');
      }
    };
    const submit = async (event: SubmitEvent) => {
      event.preventDefault();
      if (submitting) return;
      status.hidden = true;
      const businessNumber = form.querySelector<HTMLInputElement>('[name="businessNumber"]');
      if (businessNumber) cleanDigits(businessNumber, 10);
      const phoneInput = form.querySelector<HTMLInputElement>('[name="phone"]');
      if (phoneInput) cleanDigits(phoneInput, 11);
      const values = formValues();
      const errors = validateTossPosLead(values);
      if (Object.keys(errors).length) { showErrors(errors); return; }
      clearErrors();
      submitting = true;
      button.disabled = true;
      button.textContent = '접수 중…';
      form.setAttribute('aria-busy', 'true');
      let failure: string | null = null;
      let saved = false;
      try {
        requestId ??= crypto.randomUUID();
        await submitTossPosLead(fetch, `${api}/toss-pos/consultations/landing`, values, requestId);
        saved = true;
      } catch (error) {
        failure = error instanceof Error ? error.message : '상담 신청을 접수하지 못했습니다. 다시 시도해 주세요.';
      } finally {
        submitting = false;
        button.textContent = originalButtonText;
        button.disabled = history.value === '과거 또는 현재 가입 이력 있음';
        form.removeAttribute('aria-busy');
      }
      if (failure) { status.setAttribute('role', 'alert'); notice(failure, 'error'); return; }
      if (saved) { form.reset(); requestId = null; onSuccessRef.current?.(); window.alert('상담 신청이 접수되었습니다.'); }
    };
    history.addEventListener('change', eligibility);
    form.addEventListener('input', onFieldChange);
    form.addEventListener('change', onFieldChange);
    form.addEventListener('submit', submit);
    eligibility();
    return () => { numericCleanup.forEach(cleanup => cleanup()); container?.removeEventListener('click', navigate); history.removeEventListener('change', eligibility); form.removeEventListener('input', onFieldChange); form.removeEventListener('change', onFieldChange); form.removeEventListener('submit', submit); };
  }, []);

  return <div ref={root} className="odtoss-landing" dangerouslySetInnerHTML={{ __html: markup }} />;
}
