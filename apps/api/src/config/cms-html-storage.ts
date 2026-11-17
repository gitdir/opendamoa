import { open, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { isAbsolute, join, relative, resolve } from 'node:path';
import sanitizeHtml from 'sanitize-html';
import { CmsCssError, safeCmsInlineStyle, scopeCmsCss } from './cms-css';

export class CmsHtmlError extends Error {}

export function cmsHtmlDirectory(): string {
  const configured = process.env.CMS_HTML_DIR;
  if (configured) {
    if (!isAbsolute(configured)) throw new CmsHtmlError('설정된 CMS HTML 저장 경로가 올바르지 않습니다.');
    return configured;
  }
  if (process.env.NODE_ENV === 'production') throw new CmsHtmlError('CMS HTML 저장소가 설정되지 않았습니다.');
  return resolve(__dirname, '../../../../pages');
}

export function validCmsHtmlPath(path: string): boolean {
  return path.length <= 255 && /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.html$/.test(path);
}

export async function readCmsContent(path: string): Promise<{ html: string; css: string; scope: string }> {
  if (!validCmsHtmlPath(path)) throw new CmsHtmlError('HTML 파일 경로는 저장소 안의 상대 .html 경로여야 합니다.');
  try {
    const root = await realpath(cmsHtmlDirectory());
    const file = await realpath(join(root, ...path.split('/')));
    const inside = relative(root, file);
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) throw new CmsHtmlError('HTML 파일이 저장소 밖에 있습니다.');
    const info = await stat(file);
    if (!info.isFile() || info.size > 1024 * 1024) throw new CmsHtmlError('HTML 파일을 읽을 수 없거나 크기가 너무 큽니다.');
    const handle = await open(file, 'r');
    try {
      const source = await handle.readFile({ encoding: 'utf8' });
      if (/<!doctype\b|<\/?(?:html|head|body)\b/i.test(source)) throw new CmsHtmlError('HTML 파일에 html, head, body 태그가 포함되어 있습니다. 해당 태그를 제거하고 페이지에 표시할 내용만 남겨 주세요.');
      const scope = `cms-${createHash('sha256').update(path).digest('hex').slice(0, 12)}`;
      const styles: string[] = [];
      const fragment = source.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_match, css: string) => { styles.push(css); return ''; });
      let css: string;
      try { css = styles.length ? scopeCmsCss(styles.join('\n'), scope) : ''; }
      catch (error) { throw new CmsHtmlError(error instanceof CmsCssError ? error.message : 'CSS 내용을 확인해 주세요.'); }
      const html = sanitizeHtml(fragment, {
        allowedTags: ['section','article','div','h1','h2','h3','h4','h5','p','br','ul','ol','li','table','thead','tbody','tr','th','td','a','img','strong','em','b','i','blockquote','hr','figure','figcaption','span','svg','path','rect','circle'],
        allowedAttributes: { '*':['class','id','style'], a:['href','title'], img:['src','alt','width','height','loading'], th:['scope','colspan','rowspan'], td:['colspan','rowspan'], svg:['viewbox','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','width','height'], path:['d','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin'], rect:['x','y','width','height','rx','fill','stroke','stroke-width'], circle:['cx','cy','r','fill','stroke','stroke-width'] },
        allowedSchemes: ['http','https','mailto','tel'],
        allowedSchemesByTag: { img:['http','https'] },
        allowProtocolRelative: false,
        parseStyleAttributes: false,
        transformTags: { '*': (tagName, attributes) => {
          const next = { ...attributes };
          if (next.class) next.class = next.class.split(/\s+/).filter(token => /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(token)).join(' ');
          if (next.id) next.id = /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(next.id) ? `${scope}-${next.id}` : '';
          if (tagName === 'a' && next.href?.startsWith('#')) next.href = /^#[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(next.href) ? `#${scope}-${next.href.slice(1)}` : '';
          if (next.style) next.style = safeCmsInlineStyle(next.style);
          return { tagName, attribs: next };
        } },
        nonTextTags: ['script','style','textarea'],
      });
      return { html, css, scope };
    } finally { await handle.close(); }
  } catch (error) {
    if (error instanceof CmsHtmlError) throw error;
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') throw new CmsHtmlError('HTML 파일을 찾을 수 없습니다. 저장 경로와 파일명을 확인해 주세요.');
    throw new CmsHtmlError('HTML 파일을 읽을 수 없습니다.');
  }
}

export async function readCmsHtml(path: string): Promise<string> {
  return (await readCmsContent(path)).html;
}
