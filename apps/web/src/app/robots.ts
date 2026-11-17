import type { MetadataRoute } from 'next';
import { sitemapOrigin } from '../lib/sitemap';

export default async function robots(): Promise<MetadataRoute.Robots> {
  try {
    const origin = await sitemapOrigin();
    return { rules: { userAgent: '*', allow: '/', disallow: ['/odadmin/', '/mypage', '/partner', '/login', '/signup', '/register-business', '/search'] }, sitemap: `${origin}/sitemap.xml` };
  } catch {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
}
