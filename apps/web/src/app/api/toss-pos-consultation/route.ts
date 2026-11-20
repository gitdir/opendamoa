import { loadTossPosConsultationSource } from '../../../lib/tossPosConsultationSource';

export const dynamic = 'force-dynamic';

export async function GET() {
  const source = await loadTossPosConsultationSource();
  return source
    ? Response.json(source, { headers: { 'Cache-Control': 'no-store' } })
    : new Response('Consultation form unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
