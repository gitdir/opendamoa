import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export async function readCmsHtmlSource(name: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]+\.html$/.test(name)) return null;
  const base = process.cwd();
  // 배포 산출물의 위치가 프로젝트 루트 또는 웹 앱 루트여도 동일한 HTML을 읽는다.
  const roots = process.env.NODE_ENV === 'production'
    ? [resolve(base, 'cms-pages'), resolve(base, '.next/cms-pages'), resolve(base, 'apps/web/.next/cms-pages')]
    : [resolve(base, 'pages'), resolve(base, '../../pages')];
  for (const root of roots) {
    try { return await readFile(resolve(root, name), 'utf8'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  return null;
}
