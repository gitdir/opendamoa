import { BadRequestException } from '@nestjs/common';
import { parseDocument } from 'htmlparser2';

export type SafeMeta = { name: string; content: string };
export type SafeSnippet = { kind: 'script'; src?: string; code?: string; id: string; async?: boolean; defer?: boolean; type?: 'module' } | { kind: 'noscript'; html: string };

function invalid(label: string): never { throw new BadRequestException(`${label} 형식을 확인해 주세요.`); }
function textNode(node: { type: string; data?: string }) { return node.type === 'text' && !node.data?.trim(); }
function httpsUrl(value: string): boolean {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && value.length <= 2048; }
  catch { return false; }
}
function escapeAttribute(value: string) { return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

export function parseExtraMeta(input: string): SafeMeta[] {
  if (input.length > 10000) invalid('추가 메타태그');
  const seen = new Set<string>();
  const tags: SafeMeta[] = [];
  for (const node of parseDocument(input).children) {
    if (textNode(node)) continue;
    if (node.type !== 'tag' || node.name !== 'meta') invalid('추가 메타태그');
    const attrs = node.attribs;
    if (Object.keys(attrs).sort().join(',') !== 'content,name') invalid('추가 메타태그');
    const name = attrs.name?.trim().toLowerCase();
    const content = attrs.content?.trim();
    if (!name || !/^[a-z][a-z0-9_.:-]{0,99}$/.test(name) || !content || content.length > 1000 || seen.has(name) || /^(?:description|keywords|robots|viewport|charset|title|og:|twitter:)/.test(name)) invalid('추가 메타태그');
    seen.add(name); tags.push({ name, content });
    if (tags.length > 30) invalid('추가 메타태그');
  }
  return tags;
}

export function parseSnippets(input: string): SafeSnippet[] {
  if (input.length > 30000) invalid('공통 스크립트');
  const result: SafeSnippet[] = [];
  for (const node of parseDocument(input, { decodeEntities: false }).children) {
    if (textNode(node)) continue;
    if ((node.type !== 'script' && node.type !== 'tag') || !['script', 'noscript'].includes(node.name)) invalid('공통 스크립트');
    if (node.name === 'script') {
      const attrs = node.attribs;
      if (Object.keys(attrs).some(key => !['src', 'async', 'defer', 'id', 'type'].includes(key)) || attrs.type && attrs.type !== 'text/javascript' && attrs.type !== 'module') invalid('공통 스크립트');
      if (attrs.src && !httpsUrl(attrs.src)) invalid('공통 스크립트');
      if (attrs.id && !/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(attrs.id)) invalid('공통 스크립트');
      if (node.children.some(child => child.type !== 'text')) invalid('공통 스크립트');
      const code = node.children.map(child => child.type === 'text' ? child.data : '').join('');
      if (attrs.src && code.trim() || !attrs.src && !code.trim()) invalid('공통 스크립트');
      result.push({ kind: 'script', ...(attrs.src ? { src: attrs.src } : { code }), id: attrs.id || `site-script-${result.length}`, async: 'async' in attrs, defer: 'defer' in attrs, ...(attrs.type === 'module' ? { type: 'module' as const } : {}) });
    } else {
      if (Object.keys(node.attribs).length || node.children.length !== 1) invalid('공통 스크립트');
      const child = node.children[0];
      if (child.type !== 'tag' || !['iframe', 'img'].includes(child.name)) invalid('공통 스크립트');
      const attrs = child.attribs;
      if (Object.keys(attrs).some(key => !['src', 'width', 'height', 'style'].includes(key)) || !attrs.src || !httpsUrl(attrs.src)) invalid('공통 스크립트');
      if (attrs.width && !/^\d{1,4}$/.test(attrs.width) || attrs.height && !/^\d{1,4}$/.test(attrs.height) || attrs.style && !/^display\s*:\s*none\s*;?\s*(visibility\s*:\s*hidden\s*;?)?$/i.test(attrs.style)) invalid('공통 스크립트');
      const tag = child.name;
      const safe = `<${tag} src="${escapeAttribute(attrs.src)}"${attrs.width ? ` width="${attrs.width}"` : ''}${attrs.height ? ` height="${attrs.height}"` : ''}${attrs.style ? ' style="display:none"' : ''}></${tag}>`;
      result.push({ kind: 'noscript', html: safe });
    }
    if (result.length > 30) invalid('공통 스크립트');
  }
  return result;
}
