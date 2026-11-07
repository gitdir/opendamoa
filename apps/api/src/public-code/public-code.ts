import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CODE_LENGTH = 12;
const MAX_ATTEMPTS = 10;

export function generatePublicCode(): string {
  let code = '';
  for (let index = 0; index < CODE_LENGTH; index++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

type DuplicateKeyError = { code?: string; errno?: number; sqlMessage?: string; message?: string };

function isCodeCollision(error: unknown, indexName: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const mysql = error as DuplicateKeyError;
  return mysql.code === 'ER_DUP_ENTRY' && mysql.errno === 1062 &&
    (mysql.sqlMessage ?? mysql.message ?? '').includes(indexName);
}

// 공개 코드 고유 키 충돌만 다시 시도하고 다른 DB 오류는 그대로 전달한다.
export async function createWithPublicCode<T>(indexName: string, create: (code: string) => Promise<T>, generate = generatePublicCode): Promise<T> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try { return await create(generate()); }
    catch (error) {
      if (!isCodeCollision(error, indexName)) throw error;
      if (attempt === MAX_ATTEMPTS - 1) throw new Error('Public code collision retry limit reached');
    }
  }
  throw new Error('Public code collision retry limit reached');
}
