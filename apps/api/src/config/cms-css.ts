import postcss, { type AtRule, type Declaration, type Rule } from 'postcss';

export class CmsCssError extends Error {}

const blockedValue = /\b(?:url|image-set|expression)\s*\(|@import|-moz-binding|behavior\s*:|[\\<]|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i;
const propertyName = /^(?:--[a-zA-Z][a-zA-Z0-9_-]*|-?[a-zA-Z][a-zA-Z0-9-]*)$/;

function safeDeclaration(declaration: Declaration) {
  const value = declaration.value.replace(/\/\*[\s\S]*?\*\//g, '');
  if (!propertyName.test(declaration.prop) || ['behavior', '-moz-binding'].includes(declaration.prop.toLowerCase()) || blockedValue.test(value)) throw new CmsCssError('안전하지 않은 CSS 속성이 포함되어 있습니다.');
  declaration.value = value;
}

function selectors(value: string) {
  const parts: string[] = [];
  let start = 0, parentheses = 0, brackets = 0, quote = '';
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '(') parentheses++;
    if (char === ')') parentheses--;
    if (char === '[') brackets++;
    if (char === ']') brackets--;
    if (parentheses < 0 || brackets < 0) throw new CmsCssError('CSS 선택자를 확인해 주세요.');
    if (char === ',' && !parentheses && !brackets) { parts.push(value.slice(start, index).trim()); start = index + 1; }
  }
  parts.push(value.slice(start).trim());
  if (quote || parentheses || brackets || parts.some(part => !part || /[{};@\\<]|&/.test(part))) throw new CmsCssError('CSS 선택자를 확인해 주세요.');
  return parts;
}

function insideKeyframes(rule: Rule) {
  let parent: Rule['parent'] | undefined = rule.parent;
  while (parent) { if (parent.type === 'atrule' && (parent as AtRule).name.toLowerCase() === 'keyframes') return true; parent = parent.parent as Rule['parent'] | undefined; }
  return false;
}

export function scopeCmsCss(source: string, scope: string) {
  if (source.length > 100_000 || /[\\<]/.test(source)) throw new CmsCssError('CSS 내용을 확인해 주세요.');
  let root;
  try { root = postcss.parse(source); } catch { throw new CmsCssError('CSS 문법을 확인해 주세요.'); }
  const names = new Map<string, string>();
  root.walkAtRules(rule => {
    const name = rule.name.toLowerCase();
    if (name === 'media') {
      if (!rule.params || /[{};@\\<>]|url\s*\(/i.test(rule.params)) throw new CmsCssError('미디어 조건을 확인해 주세요.');
      return;
    }
    if (name === 'keyframes' && /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(rule.params)) {
      names.set(rule.params, `cms-${scope}-${rule.params}`);
      rule.params = names.get(rule.params)!;
      return;
    }
    throw new CmsCssError('허용되지 않은 CSS 규칙이 포함되어 있습니다.');
  });
  let count = 0;
  root.walkRules(rule => {
    count++;
    if (count > 500) throw new CmsCssError('CSS 규칙이 너무 많습니다.');
    if (insideKeyframes(rule)) {
      if (!/^(?:from|to|\d+(?:\.\d+)?%)(?:\s*,\s*(?:from|to|\d+(?:\.\d+)?%))*$/.test(rule.selector)) throw new CmsCssError('애니메이션 구간을 확인해 주세요.');
      return;
    }
    rule.selector = selectors(rule.selector).map(selector => `[data-cms-scope="${scope}"] ${selector.replace(/#([A-Za-z][A-Za-z0-9_-]*)/g, (_match, id: string) => `#${scope}-${id}`)}`).join(', ');
  });
  root.walkDecls(declaration => {
    safeDeclaration(declaration);
    if (declaration.prop === 'animation' || declaration.prop === 'animation-name') {
      for (const [name, scoped] of names) declaration.value = declaration.value.replace(new RegExp(`(^|[^A-Za-z0-9_-])${name}(?=$|[^A-Za-z0-9_-])`, 'g'), (_match, before: string) => before + scoped);
    }
  });
  root.walkComments(comment => { comment.remove(); });
  return root.toString();
}

export function safeCmsInlineStyle(source: string) {
  if (!source || source.length > 1000 || /[{}\\<>]/.test(source)) return '';
  try {
    const root = postcss.parse(`x{${source}}`);
    const rule = root.first as Rule;
    if (root.nodes.length !== 1 || rule.type !== 'rule') return '';
    rule.walkDecls(safeDeclaration);
    if (rule.nodes?.some(node => node.type !== 'decl' && node.type !== 'comment')) return '';
    return rule.nodes?.filter(node => node.type === 'decl').map(node => node.toString()).join(';') ?? '';
  } catch { return ''; }
}
