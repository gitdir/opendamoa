import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

export type BusinessImageFile = { buffer: Buffer; originalname: string; mimetype: string; size: number };
const defaultRoot = resolve(__dirname, '../../../../uploads/business-images');

export function businessImageRoot() {
  const configured = process.env.BUSINESS_IMAGE_STORAGE_ROOT;
  if (configured && !isAbsolute(configured)) throw new InternalServerErrorException('이미지 저장소 설정이 올바르지 않습니다.');
  if (!configured && process.env.NODE_ENV === 'production') throw new InternalServerErrorException('운영 이미지 저장소를 설정해 주세요.');
  return configured ? resolve(configured) : defaultRoot;
}

export async function readLegacySignImage(kind: string, key: string) {
  if (!['sign', 'sign_portfolio'].includes(kind) || !/^[a-f0-9]{64}\.(?:jpg|png)$/.test(key)) return null;
  // 로컬의 기존 공개 파일은 그대로 두고, 운영에서는 영속 이미지 루트의 같은 논리 경로를 읽는다.
  if (process.env.NODE_ENV === 'production') businessImageRoot();
  const root = process.env.BUSINESS_IMAGE_STORAGE_ROOT
    ? join(businessImageRoot(), 'legacy', 'signshops')
    : resolve(__dirname, '../../../../apps/web/public/uploads/legacy/signshops');
  const buffer = await readFile(join(root, kind, key)).catch(() => null);
  return buffer ? { buffer, mime: key.endsWith('.png') ? 'image/png' : 'image/jpeg' } : null;
}
export function imageKey(url: string) {
  const match = /^\/business-images\/([a-f0-9]{64}\.(?:jpg|png|webp))$/.exec(url);
  return match?.[1] ?? null;
}
export async function saveBusinessImage(file?: BusinessImageFile): Promise<string | null> {
  if (!file) return null;
  if (file.size < 1 || file.size > 5 * 1024 * 1024 || file.buffer.length !== file.size) throw new BadRequestException('대표이미지는 5MB 이하 JPG, PNG, WEBP 파일만 등록할 수 있습니다.');
  const types = [
    { mime: 'image/jpeg', ext: 'jpg', matches: () => file.buffer.length > 16 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff && file.buffer.at(-2) === 0xff && file.buffer.at(-1) === 0xd9 },
    { mime: 'image/png', ext: 'png', matches: () => file.buffer.length > 24 && file.buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && file.buffer.toString('ascii', file.buffer.length - 8, file.buffer.length - 4) === 'IEND' },
    { mime: 'image/webp', ext: 'webp', matches: () => file.buffer.length > 16 && file.buffer.toString('ascii', 0, 4) === 'RIFF' && file.buffer.readUInt32LE(4) + 8 === file.buffer.length && file.buffer.toString('ascii', 8, 12) === 'WEBP' },
  ];
  const type = types.find(item => item.mime === file.mimetype && item.matches());
  if (!type || !new RegExp(`\\.(jpe?g|png|webp)$`, 'i').test(file.originalname) || (type.ext === 'jpg' && !/\.jpe?g$/i.test(file.originalname)) || (type.ext !== 'jpg' && !file.originalname.toLowerCase().endsWith(`.${type.ext}`))) throw new BadRequestException('이미지 형식과 파일 확장자를 확인해 주세요.');
  const key = `${randomBytes(32).toString('hex')}.${type.ext}`;
  await mkdir(businessImageRoot(), { recursive: true });
  await writeFile(join(businessImageRoot(), key), file.buffer, { flag: 'wx', mode: 0o644 });
  return `/business-images/${key}`;
}
export async function discardBusinessImage(url: string | null) {
  const key = url && imageKey(url);
  if (key) await unlink(join(businessImageRoot(), key)).catch(() => undefined);
}
export async function readBusinessImage(key: string) {
  if (!/^[a-f0-9]{64}\.(?:jpg|png|webp)$/.test(key)) return null;
  const buffer = await readFile(join(businessImageRoot(), key)).catch(() => null);
  if (!buffer) return null;
  return { buffer, mime: key.endsWith('.png') ? 'image/png' : key.endsWith('.webp') ? 'image/webp' : 'image/jpeg' };
}
