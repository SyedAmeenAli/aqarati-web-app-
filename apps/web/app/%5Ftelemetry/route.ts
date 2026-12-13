import { MAX_BEACON_BYTES, MAX_REPORT_BYTES, MAX_REPORTS, sanitizeBeacon, sanitizeCspReport } from '../../src/lib/telemetry';

export const dynamic = 'force-dynamic';

// Cloud Error Reporting picks up a log entry with this type; the message carries no stack and no personal data.
const REPORTED_ERROR = 'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent';

/** The body as text, or null once it is larger than `limit` bytes (stops reading there). */
async function readCapped(request: Request, limit: number): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** CSP and Trusted Types violations sent by the Reporting API: one log line per violation (type csp). */
async function reports(request: Request): Promise<Response> {
  const body = await readCapped(request, MAX_REPORT_BYTES);
  if (body === null) return new Response(null, { status: 413 });
  let batch: unknown;
  try {
    batch = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const host = new URL(request.url).host;
  const violations = (Array.isArray(batch) ? batch : [])
    .slice(0, MAX_REPORTS)
    .map((report) => sanitizeCspReport(report, host))
    .filter((event) => event !== null);
  if (violations.length === 0) return new Response(null, { status: 400 });
  for (const event of violations) console.log(JSON.stringify({ severity: 'WARNING', type: 'csp', message: 'web csp violation', event }));
  return new Response(null, { status: 204 });
}

/** Beacon from browsers: one structured log line (Cloud Logging reads JSON with a severity), then 204. */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim() === 'application/reports+json') return reports(request);
  const body = await readCapped(request, MAX_BEACON_BYTES);
  if (body === null) return new Response(null, { status: 413 });
  let event;
  try {
    event = sanitizeBeacon(JSON.parse(body));
  } catch {
    event = null;
  }
  if (event === null) return new Response(null, { status: 400 });
  const line =
    event.kind === 'error'
      ? { severity: 'ERROR', '@type': REPORTED_ERROR, message: `${event.name} in the browser at ${event.path}`, event }
      : { severity: 'INFO', type: 'vitals', message: 'web telemetry', event };
  console.log(JSON.stringify(line));
  return new Response(null, { status: 204 });
}
