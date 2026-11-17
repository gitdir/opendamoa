import sanitizeHtml from 'sanitize-html';

// 스토리 편집기의 서식 기능만 허용하고, 약관에는 게시판 전용 이미지 업로드를 허용하지 않는다.
export function sanitizeLegalHtml(value: string): string {
  return sanitizeHtml(value, {
    allowedTags: ['p', 'br', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      p: ['style'], div: ['style'], span: ['style'],
      h1: ['style'], h2: ['style'], h3: ['style'], h4: ['style'],
      table: ['style'], th: ['style'], td: ['style'],
    },
    allowedSchemes: ['https', 'http', 'mailto'],
    allowedStyles: {
      '*': {
        'text-align': [/^(left|center|right)$/],
        color: [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(\d{1,3},\s*\d{1,3},\s*\d{1,3}\)$/],
        'font-size': [/^\d{1,2}px$/],
      },
    },
    transformTags: { a: (_tag, attrs) => ({ tagName: 'a', attribs: { ...attrs, rel: 'noopener noreferrer' } }) },
  });
}
