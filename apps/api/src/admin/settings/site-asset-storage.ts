import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

export type SiteAssetFile = { buffer: Buffer; originalname: string; mimetype: string; size: number };
export type SiteAssetKind = 'og' | 'favicon' | 'apple' | 'android192' | 'android512' | 'maskable';
const fileKeyPattern = /^[a-f0-9]{48}\.(?:jpg|png|webp|ico)$/;

function storageRoot() {
  const configured = process.env.SITE_ASSET_STORAGE_ROOT;
  if (configured && !isAbsolute(configured)) throw new InternalServerErrorException('사이트 이미지 저장소 경로가 올바르지 않습니다.');
  if (!configured && process.env.NODE_ENV === 'production') throw new InternalServerErrorException('운영 사이트 이미지 저장소를 설정해 주세요.');
  return configured ? resolve(configured) : resolve(__dirname, '../../../../../uploads/site-assets');
}

function pngDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 57 || !buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return null;
  if (buffer.readUInt32BE(8) !== 13 || buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buffer.readUInt32BE(16), height = buffer.readUInt32BE(20);
  if (!width || !height || width > 4096 || height > 4096) return null;
  let offset = 8, hasData = false, ended = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (length > buffer.length - offset - 12) return null;
    let crc = 0xffffffff;
    for (const byte of buffer.subarray(offset + 4, offset + 8 + length)) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
    if ((crc ^ 0xffffffff) >>> 0 !== buffer.readUInt32BE(offset + 8 + length)) return null;
    if (type === 'IDAT') hasData = true;
    if (type === 'IEND') { ended = length === 0 && offset + 12 === buffer.length; break; }
    offset += length + 12;
  }
  return hasData && ended ? { width, height } : null;
}

function validIco(buffer: Buffer): boolean {
  if (buffer.length < 22 || !buffer.subarray(0, 4).equals(Buffer.from([0,0,1,0]))) return false;
  const count = buffer.readUInt16LE(4);
  if (!count || count > 32 || buffer.length < 6 + 16 * count) return false;
  for (let index = 0; index < count; index++) {
    const entry = 6 + 16 * index;
    const size = buffer.readUInt32LE(entry + 8), start = buffer.readUInt32LE(entry + 12);
    if (!size || start < 6 + 16 * count || start > buffer.length || size > buffer.length - start) return false;
  }
  return true;
}

function fileType(file: SiteAssetFile, kind: SiteAssetKind) {
  const b = file.buffer;
  const ext = file.originalname.toLowerCase().split('.').at(-1);
  const png = pngDimensions(b);
  const jpeg = b.length > 16 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9;
  const webp = b.length > 16 && b.toString('ascii', 0, 4) === 'RIFF' && b.readUInt32LE(4) + 8 === b.length && b.toString('ascii', 8, 12) === 'WEBP';
  if (ext === 'png' && file.mimetype === 'image/png' && png) {
    const expected = { apple: 180, android192: 192, android512: 512, maskable: 512 }[kind as 'apple' | 'android192' | 'android512' | 'maskable'];
    if (kind === 'og' || kind === 'favicon' && png.width === png.height && png.width >= 16 && png.width <= 512 || expected && png.width === expected && png.height === expected) return 'png';
    throw new BadRequestException(kind === 'favicon' ? '파비콘 PNG는 16~512픽셀 정사각형이어야 합니다.' : `아이콘 PNG는 ${expected}×${expected}픽셀이어야 합니다.`);
  }
  if (kind === 'og' && (ext === 'jpg' || ext === 'jpeg') && file.mimetype === 'image/jpeg' && jpeg) return 'jpg';
  if (kind === 'og' && ext === 'webp' && file.mimetype === 'image/webp' && webp) return 'webp';
  if (kind === 'favicon' && ext === 'ico' && ['image/x-icon', 'image/vnd.microsoft.icon', 'application/octet-stream'].includes(file.mimetype) && validIco(b)) return 'ico';
  throw new BadRequestException(kind === 'og' ? 'OG 이미지는 JPG, PNG, WEBP 파일만 등록할 수 있습니다.' : kind === 'favicon' ? '파비콘은 ICO 또는 PNG 파일만 등록할 수 있습니다.' : '홈 화면 아이콘은 지정된 크기의 PNG 파일만 등록할 수 있습니다.');
}

export async function saveSiteAsset(file: SiteAssetFile, kind: SiteAssetKind) {
  const maximum = kind === 'og' ? 5 * 1024 * 1024 : kind === 'favicon' ? 1024 * 1024 : 2 * 1024 * 1024;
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
