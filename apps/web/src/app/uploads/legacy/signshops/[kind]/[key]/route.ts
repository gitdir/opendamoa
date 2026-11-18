export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; key: string }> }) {
  const { kind, key } = await params;
  if (!['sign', 'sign_portfolio'].includes(kind) || !/^[a-f0-9]{64}\.(?:jpg|png)$/.test(key)) return new Response(null, { status: 404 });
  try {
    const upstream = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/uploads/legacy/signshops/${kind}/${key}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!upstream.ok || !upstream.body) return new Response(null, { status: upstream.status === 404 ? 404 : 503 });
    return new Response(upstream.body, { headers: { 'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return new Response(null, { status: 503 }); }
}
