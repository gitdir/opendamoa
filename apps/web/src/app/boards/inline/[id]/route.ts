import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[1-9]\d*$/.test(id)) return new NextResponse(null, { status: 404 });
  const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
  const response = await fetch(`${api}/boards/inline/${id}`, { headers: { cookie: request.headers.get('cookie') ?? '' }, cache: 'no-store' });
  if (!response.ok) return new NextResponse(null, { status: response.status === 401 ? 401 : 404 });
  const type = response.headers.get('content-type') ?? '';
  if (!['image/jpeg','image/png','image/webp'].includes(type)) return new NextResponse(null, { status: 404 });
  return new NextResponse(response.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}
