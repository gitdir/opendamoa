// 업체 카테고리가 웹의 고정 경로를 사용하지 못하게 한다.
export const reservedCategoryPaths = new Set(['account-recovery', 'admin', 'api', 'boards', 'business', 'business-images', 'categories', 'franchise', 'legacy', 'login', 'manage-business', 'marketing-consent', 'match', 'mypage', 'odadmin', 'pages', 'partner', 'privacy', 'register-business', 'search', 'signup', 'site-assets', 'sitemaps', 'terms', 'uploads']);

export const categoryPath = (code: string) => `/${code}`;
