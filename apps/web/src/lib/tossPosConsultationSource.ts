import { readCmsHtmlSource } from './cmsHtmlSource';

export async function loadTossPosConsultationSource(): Promise<{ formMarkup: string; landingCss: string } | null> {
  const source = await readCmsHtmlSource('toss-pos.html');
  if (source) {
    const css = source.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1];
    const formMarkup = source.match(/<div class="consult-card">[\s\S]*?<\/form>\s*<\/div>/i)?.[0];
    // 인라인 폼과 모달 폼이 동시에 존재해도 label의 대상이 섞이지 않도록 ID를 분리합니다.
    const modalMarkup = formMarkup?.replace(/\b(id|for|aria-describedby)="odt-/g, '$1="odt-modal-');
    return css && modalMarkup ? { formMarkup: modalMarkup, landingCss: css } : null;
  }
  return null;
}
