import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

export type SiteAssetFile = { buffer: Buffer; originalname: string; mimetype: string; size: number };
const fileKeyPattern = /^[a-f0-9]{48}\.(?:jpg|png|webp|ico)$/;

function storageRoot() {
  const configured = process.env.SITE_ASSET_STORAGE_ROOT;
  if (configured && !isAbsolute(configured)) throw new InternalServerErrorException('사이트 이미지 저장소 경로가 올바르지 않습니다.');
  if (!configured && process.env.NODE_ENV === 'production') throw new InternalServerErrorException('운영 사이트 이미지 저장소를 설정해 주세요.');
  return configured ? resolve(configured) : resolve(__dirname, '../../../../../uploads/site-assets');
}

function fileType(file: SiteAssetFile, kind: 'og' | 'favicon') {
  const b = file.buffer;
  const ext = file.originalname.toLowerCase().split('.').at(-1);
  const png = b.length > 24 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && b.toString('ascii', b.length - 8, b.length - 4) === 'IEND';
  const jpeg = b.length > 16 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9;
  const webp = b.length > 16 && b.toString('ascii', 0, 4) === 'RIFF' && b.readUInt32LE(4) + 8 === b.length && b.toString('ascii', 8, 12) === 'WEBP';
  const ico = b.length > 6 && b.subarray(0, 4).equals(Buffer.from([0,0,1,0])) && b.readUInt16LE(4) > 0;
  if (ext === 'png' && file.mimetype === 'image/png' && png) return 'png';
  if (kind === 'og' && (ext === 'jpg' || ext === 'jpeg') && file.mimetype === 'image/jpeg' && jpeg) return 'jpg';
  if (kind === 'og' && ext === 'webp' && file.mimetype === 'image/webp' && webp) return 'webp';
  if (kind === 'favicon' && ext === 'ico' && ['image/x-icon', 'image/vnd.microsoft.icon', 'application/octet-stream'].includes(file.mimetype) && ico) return 'ico';
  throw new BadRequestException(kind === 'og' ? 'OG 이미지는 JPG, PNG, WEBP 파일만 등록할 수 있습니다.' : '파비콘은 ICO 또는 PNG 파일만 등록할 수 있습니다.');
}

export async function saveSiteAsset(file: SiteAssetFile, kind: 'og' | 'favicon') {
  const maximum = kind === 'og' ? 5 * 1024 * 1024 : 1024 * 1024;
  if (!file.size || file.size > maximum || file.buffer.length !== file.size) throw new BadRequestException('이미지 파일 크기를 확인해 주세요.');
  const key = `${randomBytes(24).toString('hex')}.${fileType(file, kind)}`;
  await mkdir(storageRoot(), { recursive: true });
  await writeFile(join(storageRoot(), key), file.buffer, { flag: 'wx', mode: 0o644 });
  return `/site-assets/${key}`;
}

export async function readSiteAsset(key: string) {
  if (!fileKeyPattern.test(key)) return null;
  const buffer = await readFile(join(storageRoot(), key)).catch(() => null);
  if (!buffer) return null;
  const mime = key.endsWith('.png') ? 'image/png' : key.endsWith('.webp') ? 'image/webp' : key.endsWith('.ico') ? 'image/x-icon' : 'image/jpeg';
  return { buffer, mime };
}

export async function discardSiteAsset(url: string | null) {
  const key = url?.startsWith('/site-assets/') ? url.slice('/site-assets/'.length) : null;
  if (key && fileKeyPattern.test(key)) await unlink(join(storageRoot(), key)).catch(() => undefined);
}
