export type Business = { isPaid?: boolean; id: string; businessCode?: string; name: string; location: string; serviceRegions?: string[]; tags: string[]; description: string; category: 'signs' | 'pos' | 'other'; imageUrl?: string | null; imageAlt?: string; phone?: string | null };
const names = [
  ['전주몬스터디자인','전북 전주시 완산구','간판,전광판,현수막,LED간판'],['유일광고사','전북 전주시 완산구','간판,현수막,LED채널,학교표지'],['제이플랜','전북 완주군','간판,현수막,배너,명함'],['도시광고산업','전북 전주시 덕진구','간판,현수막,시트지,아크릴'],['공전광고기획','전북 전주시','간판,현수막,썬팅,시트지'],['브랜드디자인','충남 천안시','리플렛,배너,간판디자인,디자인'],
  ['포스뱅크','서울 구로구','카드단말기,포스시스템,무선단말기'],['킹오더 브라더스','경기 수원시','키오스크,테이블오더,단말기포스'],['그레이스정보통신','인천 부평구','POS,포스카드단말기,무선카드단말기'],['한솔키오스크','경기 성남시','키오스크,무인주문기,포스시스템'],['나이스포스','대전 유성구','포스시스템,카드단말기,키오스크'],['스마트오더','광주 서구','키오스크,무인결제,테이블오더'],
] as const;
export const businesses: Business[] = names.map(([name,location,tags], index) => ({ id: `business-${index + 1}`, name, location, tags: tags.split(','), category: index < 6 ? 'signs' : 'pos', description: index < 6 ? '매장 간판과 광고물 제작을 상담합니다.' : '매장 주문과 결제 시스템을 상담합니다.' }));
