export type LegalDocument = { content: string | null; format: 'text' | 'html' };
export async function getLegalDocument(kind: 'privacy' | 'terms' | 'marketing'): Promise<LegalDocument> {
  try {
    const response = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/legal-documents/${kind}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) return { content: null, format: 'text' };
    const result = await response.json() as { content?: unknown; format?: unknown };
    return { content: typeof result.content === 'string' && result.content ? result.content : null, format: result.format === 'html' ? 'html' : 'text' };
  } catch { return { content: null, format: 'text' }; }
}
