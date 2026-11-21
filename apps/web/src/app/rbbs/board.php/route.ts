type Destination = { path: string };
const PUBLIC_ORIGIN = 'https://opendamoa.com';

export async function GET(request: Request) {
  const source = new URL(request.url);
  const bcode = source.searchParams.getAll('bcode');
  const table = source.searchParams.getAll('bo_table');
  const ids = source.searchParams.getAll('wr_id');
  if (bcode.length !== 1 || table.length !== 1 || bcode[0] !== table[0] || ids.length > 1) return new Response(null, { status: 404 });
  const board = bcode[0];
  if (board === 'store') return ids.length ? new Response(null, { status: 404 }) : Response.redirect(new URL('/', PUBLIC_ORIGIN), 301);
  if (!['sign', 'pos', 'story'].includes(board)) return new Response(null, { status: 404 });
  const params = new URLSearchParams({ board });
  if (ids.length) params.set('recordId', ids[0]);
  try {
    const response = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/sitemap-data/legacy-redirect?${params}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (response.status === 404) return new Response(null, { status: 404 });
    if (!response.ok) return new Response(null, { status: 503 });
    const result = await response.json() as Destination;
    // API 응답이 예상한 사이트 내부 경로가 아닐 경우 외부 주소로 이동시키지 않는다.
    if (!/^\/(?:signs|pos|boards\/story|business\/[A-Za-z0-9]{12})$/.test(result.path)) return new Response(null, { status: 503 });
    return Response.redirect(new URL(result.path, PUBLIC_ORIGIN), 301);
  } catch {
    return new Response(null, { status: 503 });
  }
}
