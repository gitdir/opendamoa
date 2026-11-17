// 검토된 문구가 게시되면 여기의 문서 내용만 교체한다. null은 미게시 상태다.
export const legalDocuments: Record<'terms' | 'privacy' | 'marketing' | 'businessPrivacy', string | null> = {
  terms: null,
  privacy: null,
  marketing: null,
  businessPrivacy: null,
};
