import { NextResponse } from 'next/server';

const api = process.env.API_URL ?? 'http://localhost:3001';

export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  if (!/^[a-f0-9]{64}\.(?:jpg|png|webp)$/.test(key)) return new NextResponse(null, { status: 404 });
  try {
    const response = await fetch(`${api}/business-images/${key}`, { cache: 'no-store' });
    if (!response.ok) return new NextResponse(null, { status: 404 });
    return new NextResponse(response.body, { headers: { 'Content-Type': response.headers.get('content-type') ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } });
  } catch { return new NextResponse(null, { status: 404 }); }
}
