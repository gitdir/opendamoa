export function validateEnvironment(values: Record<string, unknown>): Record<string, unknown> {
  const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
  const missing = required.filter(key => typeof values[key] !== 'string' || !String(values[key]).trim());
  if (missing.length) throw new Error(`Missing database environment variables: ${missing.join(', ')}`);
  const port = Number(values.DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DB_PORT must be a valid TCP port');
  return values;
}
