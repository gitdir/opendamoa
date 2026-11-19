import type { MetadataRoute } from 'next';
import { getSiteSettings } from '../lib/siteSettings';

export const dynamic = 'force-dynamic';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getSiteSettings();
  const icons: NonNullable<MetadataRoute.Manifest['icons']> = [];
  if (settings.androidIcon192Url) icons.push({ src: settings.androidIcon192Url, sizes: '192x192', type: 'image/png', purpose: 'any' });
  if (settings.androidIcon512Url) icons.push({ src: settings.androidIcon512Url, sizes: '512x512', type: 'image/png', purpose: 'any' });
  if (settings.maskableIconUrl) icons.push({ src: settings.maskableIconUrl, sizes: '512x512', type: 'image/png', purpose: 'maskable' });
  if (!icons.length && settings.faviconUrl) icons.push({ src: settings.faviconUrl, sizes: 'any', type: settings.faviconUrl.endsWith('.ico') ? 'image/x-icon' : 'image/png', purpose: 'any' });
  return {
    name: settings.siteName,
    short_name: settings.siteName,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#172B4D',
    icons,
  };
}
