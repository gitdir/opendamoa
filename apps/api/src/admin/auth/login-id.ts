export function normalizeLoginId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const loginId = value.trim().toLowerCase();
  return /^[a-z][a-z0-9_]{3,39}$/.test(loginId) ? loginId : null;
}
