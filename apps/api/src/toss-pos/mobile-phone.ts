import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

type PhoneContext = 'toss-pos' | 'landing-customer';
const aad = (context: PhoneContext) => Buffer.from(`opendamoa:${context}:phone:v1`);

export function normalizeKoreanMobilePhone(value: string): string | null {
  const digits = value.replace(/[\s-]/g, '');
  return /^01[016789]\d{7,8}$/.test(digits) ? digits : null;
}

export function formatKoreanMobilePhone(digits: string): string {
  if (!normalizeKoreanMobilePhone(digits)) throw new Error('Invalid mobile phone');
  return digits.length === 11 ? `${digits.slice(0,3)}-${digits.slice(3,7)}-${digits.slice(7)}` : `${digits.slice(0,3)}-${digits.slice(3,6)}-${digits.slice(6)}`;
}

export function getMobilePhoneLast4(digits: string): string {
  if (!normalizeKoreanMobilePhone(digits)) throw new Error('Invalid mobile phone');
  return digits.slice(-4);
}

function key(): Buffer {
  const hex = process.env.TOSS_POS_PHONE_ENCRYPTION_KEY;
  if (!hex || !/^[a-f0-9]{64}$/i.test(hex)) throw new Error('Toss POS phone encryption key is unavailable');
  return Buffer.from(hex, 'hex');
}

export function encryptMobilePhone(digits: string, context: PhoneContext = 'toss-pos'): string {
  if (!normalizeKoreanMobilePhone(digits) || digits !== digits.replace(/\D/g,'')) throw new Error('Invalid mobile phone');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(aad(context));
  const encrypted = Buffer.concat([cipher.update(digits, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64url')}:${encrypted.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}`;
}

export function decryptMobilePhone(payload: string, context: PhoneContext = 'toss-pos'): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1' || !parts.slice(1).every(part => /^[A-Za-z0-9_-]+$/.test(part))) throw new Error('Invalid encrypted phone');
  const [, ivText, encryptedText, tagText] = parts;
  const iv = Buffer.from(ivText, 'base64url');
  const encrypted = Buffer.from(encryptedText, 'base64url');
  const tag = Buffer.from(tagText, 'base64url');
  if (iv.length !== 12 || tag.length !== 16 || encrypted.length < 10 || encrypted.length > 11) throw new Error('Invalid encrypted phone');
  const decipher = createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAAD(aad(context));
  decipher.setAuthTag(tag);
  const digits = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  if (!normalizeKoreanMobilePhone(digits)) throw new Error('Invalid encrypted phone');
  return digits;
}
