export const dynamic = 'force-dynamic';

/** Uptime check: no personal data, no dependency calls. */
export function GET(): Response {
  return Response.json({ status: 'ok', build: process.env.BUILD_ID || 'local' }, { headers: { 'Cache-Control': 'no-store' } });
}
