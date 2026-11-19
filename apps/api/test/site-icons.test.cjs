const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { deflateSync } = require('node:zlib');
const { saveSiteAsset, readSiteAsset, discardSiteAsset } = require('../dist/admin/settings/site-asset-storage.js');
const { SiteSettingsService, defaultSiteSettings } = require('../dist/admin/settings/site-settings.service.js');

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const label = Buffer.from(type);
  const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(Buffer.concat([label, data])));
  return Buffer.concat([size, label, data, checksum]);
}
function png(size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4);
  header[8] = 8; header[9] = 6;
  const pixelData = Buffer.alloc(size * (size * 4 + 1));
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixelData)), chunk('IEND', Buffer.alloc(0))]);
}

test('아이콘 크기·형식 검사와 저장/제공/삭제', async () => {
  const root = await mkdtemp(join(tmpdir(), 'od-icons-'));
  const previous = process.env.SITE_ASSET_STORAGE_ROOT;
  process.env.SITE_ASSET_STORAGE_ROOT = root;
  try {
    for (const [kind, size] of [['apple',180],['android192',192],['android512',512],['maskable',512]]) {
      const buffer = png(size);
      const file = { buffer, size: buffer.length, originalname: 'icon.png', mimetype: 'image/png' };
      const url = await saveSiteAsset(file, kind);
      assert.match(url, /^\/site-assets\/[a-f0-9]{48}\.png$/);
      assert.deepEqual((await readSiteAsset(url.slice('/site-assets/'.length))).buffer, buffer);
      assert.equal((await readSiteAsset(url.slice('/site-assets/'.length))).mime, 'image/png');
      await discardSiteAsset(url);
      assert.equal(await readSiteAsset(url.slice('/site-assets/'.length)), null);
      await assert.rejects(saveSiteAsset({ ...file, buffer: png(size === 180 ? 192 : 180), size: png(size === 180 ? 192 : 180).length }, kind));
      await assert.rejects(saveSiteAsset({ ...file, mimetype: 'image/jpeg' }, kind));
      await assert.rejects(saveSiteAsset({ ...file, size: 2 * 1024 * 1024 + 1 }, kind));
    }
  } finally {
    if (previous === undefined) delete process.env.SITE_ASSET_STORAGE_ROOT;
    else process.env.SITE_ASSET_STORAGE_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test('설정 저장 시 기존 아이콘을 보존하고 명시적 삭제만 URL을 해제한다', async () => {
  const existing = { ...defaultSiteSettings, faviconUrl: '/site-assets/existing.ico', appleTouchIconUrl: '/site-assets/apple.png' };
  let saved;
  const service = new SiteSettingsService({ get: async () => existing, save: async value => { saved = value; } });
  const body = {
    siteName: existing.siteName, defaultTitle: existing.defaultTitle, titleSuffix: existing.titleSuffix,
    description: existing.description, keywords: '', canonicalUrl: '', allowIndexing: true,
    ogSiteName: '', ogTitle: '', ogDescription: '', extraMeta: '', headCode: '', bodyStartCode: '', bodyEndCode: '',
    businessCompanyName: '', businessRepresentativeName: '', businessRegistrationNumber: '', mailOrderBusinessNumber: '',
    businessAddress: '', businessContact: '', businessEmail: '', tossPosLeadNotificationEmails: '',
    removeOgImage: false, removeFavicon: false, removeAppleIcon: false,
    removeAndroidIcon192: false, removeAndroidIcon512: false, removeMaskableIcon: false,
  };
  await service.save(JSON.stringify(body), {}, 'admin-code');
  assert.equal(saved.faviconUrl, existing.faviconUrl);
  assert.equal(saved.appleTouchIconUrl, existing.appleTouchIconUrl);
  await service.save(JSON.stringify({ ...body, removeAppleIcon: true }), {}, 'admin-code');
  assert.equal(saved.faviconUrl, existing.faviconUrl);
  assert.equal(saved.appleTouchIconUrl, null);
});
