import { NextRequest } from 'next/server';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-f0-9]{48}\.(?:jpg|png|webp|ico)$/.test(key)) return new Response(null, { status: 404 });
  try {
    const upstream = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/site-assets/${key}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!upstream.ok || !upstream.body) return new Response(null, { status: 404 });
    return new Response(upstream.body, { headers: { 'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return new Response(null, { status: 503 }); }
}
