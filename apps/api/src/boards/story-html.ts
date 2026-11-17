import sanitizeHtml from 'sanitize-html';
import { BadRequestException } from '@nestjs/common';

const inlineImage = /^\/boards\/inline\/([1-9]\d*)$/;
const imageSize = [/^[1-9]\d{0,3}px$/, /^(?:100(?:\.0{1,2})?|[1-9]\d?(?:\.\d{1,2})?|0\.\d{1,2})%$/, /^auto$/];
const imageClasses = new Set(['se-component','se-image-container','se-inline-component','__se__float-none','__se__float-left','__se__float-center','__se__float-right']);
const cleanImageContainer = (tagName: string, attrs: Record<string,string>) => ({
  tagName,
  attribs: {
    ...(attrs.style ? { style: attrs.style } : {}),
    ...((attrs.class ?? '').split(/\s+/).filter(name => imageClasses.has(name)).length
      ? { class: (attrs.class ?? '').split(/\s+/).filter(name => imageClasses.has(name)).join(' ') }
      : {}),
  },
});

export function sanitizeStoryHtml(value: string) {
  const imageIds = new Set<number>();
  const html = sanitizeHtml(value, {
    allowedTags: ['p','br','div','span','h1','h2','h3','h4','blockquote','strong','b','em','i','u','s','ul','ol','li','a','table','thead','tbody','tr','th','td','figure','figcaption','img'],
    allowedAttributes: {
      a: ['href','title','target','rel'],
      img: ['src','alt','width','height','style'],
      figure: ['class','style'],
      div: ['class','style'],
      span: ['style'],
      p: ['style'],
      h1: ['style'],h2:['style'],h3:['style'],h4:['style'],
      table: ['style'],th:['style'],td:['style'],
    },
    allowedClasses: {
      div: ['se-component','se-image-container','__se__float-none','__se__float-left','__se__float-center','__se__float-right'],
      span: ['se-component','se-inline-component','se-image-container','__se__float-none','__se__float-left','__se__float-center','__se__float-right'],
    },
    allowedSchemes: ['https','http','mailto'],
    allowedStyles: {
      '*': { 'text-align': [/^(left|center|right)$/], color: [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(\d{1,3},\s*\d{1,3},\s*\d{1,3}\)$/], 'font-size': [/^\d{1,2}px$/] },
      img: { width: imageSize, height: imageSize, 'max-width': [/^100%$/] },
      figure: { width: imageSize, height: imageSize, 'padding-bottom': [/^(?:100|[1-9]\d?)%$/], 'text-align': [/^(left|center|right)$/], margin: [/^0 auto$/] },
      div: { width: imageSize, height: imageSize, 'min-width': imageSize, 'text-align': [/^(left|center|right)$/] },
      span: { width: imageSize, height: imageSize, 'min-width': imageSize },
    },
    transformTags: {
      div: (_tag, attrs) => cleanImageContainer('div', attrs),
      span: (_tag, attrs) => cleanImageContainer('span', attrs),
      img: (_tag, attrs) => {
        const match = typeof attrs.src === 'string' && inlineImage.exec(attrs.src);
        if (!match) throw new BadRequestException('본문 이미지는 게시판에 업로드한 파일만 사용할 수 있습니다.');
        imageIds.add(Number(match[1]));
        const safeAttrs: Record<string,string> = { src: attrs.src };
        if (attrs.alt) safeAttrs.alt = attrs.alt.slice(0,300);
        if (/^[1-9]\d{0,3}$/.test(attrs.width ?? '')) safeAttrs.width = attrs.width;
        if (/^[1-9]\d{0,3}$/.test(attrs.height ?? '')) safeAttrs.height = attrs.height;
        if (attrs.style) safeAttrs.style = attrs.style;
        return { tagName: 'img', attribs: safeAttrs };
      },
      a: (_tag, attrs) => ({ tagName: 'a', attribs: { ...attrs, rel: 'noopener noreferrer' } }),
    },
  });
  if (!html.replace(/<[^>]*>/g, '').trim() && imageIds.size === 0) throw new BadRequestException('본문을 입력하세요.');
  return { html, imageIds: [...imageIds] };
}
