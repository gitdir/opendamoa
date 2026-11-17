import type { Metadata } from 'next';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { TossPosLanding } from '../../../../components/TossPosLanding';

export const dynamic = 'force-dynamic';

async function loadEditableLanding(): Promise<{ markup: string; css: string } | null> {
  const candidates = [
    ...(process.env.CMS_HTML_DIR ? [join(process.env.CMS_HTML_DIR, 'toss-pos.html')] : []),
    resolve(process.cwd(), 'pages/toss-pos.html'),
    resolve(process.cwd(), '../../pages/toss-pos.html'),
  ];
  for (const path of candidates) {
    let source: string;
    try { source = await readFile(path, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    const style = source.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i);
    const opening = '<div class="odtoss-landing">';
    const start = source.indexOf(opening);
    const end = source.lastIndexOf('</div>');
    if (!style || start < 0 || end <= start || !source.includes('id="odt-lead-form"')) {
      throw new Error('Toss POS landing HTML is missing its style, root, or consultation form.');
    }
    const markup = source.slice(start + opening.length, end).replace(style[0], '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    return { markup, css: style[1] };
  }
  return null;
}

export const metadata: Metadata = {
  title: '토스 POS 신규 설치 혜택 | 오픈다모아',
  description: '토스 POS 신규 설치와 매장 홈페이지 무료 제작 및 12개월 운영비 지원 혜택을 확인해 보세요.',
  alternates: { canonical: '/pages/toss-pos' },
};

export default async function TossPosPage() {
  const landing = await loadEditableLanding();
  return <>{landing && <style dangerouslySetInnerHTML={{ __html: landing.css }} />}<TossPosLanding markup={landing?.markup} /></>;
}
