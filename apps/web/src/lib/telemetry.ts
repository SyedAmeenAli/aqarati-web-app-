// Browser beacons to /_telemetry (architecture 132.2): Web Vitals and client error types only. Nothing personal
// is kept: no query values, no error messages or stacks, no email- or phone-like path segments, no invitation token.
export const MAX_BEACON_BYTES = 2048;

const VITALS = new Set(['CLS', 'FCP', 'INP', 'LCP', 'TTFB']);
const RATINGS = new Set(['good', 'needs-improvement', 'poor']);
const ERROR_NAME = /^[A-Za-z][A-Za-z0-9]{0,39}$/;

export type TelemetryEvent =
  | { kind: 'vital'; name: string; value: number; rating?: string; path: string }
  | { kind: 'error'; name: string; path: string };

/** Path of a page on this host, without query or fragment; null for anything else. */
export function sanitizePath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/') || /^\/[/\\]/.test(value)) return null;
  const path = value.split(/[?#]/)[0] ?? '';
  return path
    .slice(0, 200)
    .split('/')
    // An invitation token is a secret: the segment after /invite is never kept.
    .map((segment, index, segments) => (/@|%40|\d{7,}/.test(segment) || segments[index - 1] === 'invite' ? ':redacted' : segment))
    .join('/');
}

export function sanitizeBeacon(input: unknown): TelemetryEvent | null {
  if (input === null || typeof input !== 'object') return null;
  const { kind, name, value, rating, path: rawPath } = input as Record<string, unknown>;
  const path = sanitizePath(rawPath);
  if (path === null || typeof name !== 'string') return null;
  if (kind === 'vital' && VITALS.has(name) && typeof value === 'number' && Number.isFinite(value)) {
    return typeof rating === 'string' && RATINGS.has(rating)
      ? { kind, name, value, rating, path }
      : { kind, name, value, path };
  }
  if (kind === 'error' && ERROR_NAME.test(name)) return { kind, name, path };
  return null;
}

/** Reports API batches (CSP violations) are larger than a beacon; at most this many reports of one batch are kept. */
export const MAX_REPORT_BYTES = 16_384;
export const MAX_REPORTS = 10;

export type CspViolation = { kind: 'csp'; directive: string; blocked: string; disposition: 'enforce' | 'report'; path: string };

const DIRECTIVE = /^[a-z][a-z-]{1,40}$/;
/** Keywords browsers send instead of a URL; any other text is not logged. */
const BLOCKED_KEYWORDS = new Set(['inline', 'eval', 'wasm-eval', 'trusted-types-policy', 'trusted-types-sink', 'self', 'data', 'blob']);

/** Only the origin of a blocked URL (never its path or query), or the keyword the browser sent. */
function blockedOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null;
  if (BLOCKED_KEYWORDS.has(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'wss:') return url.origin;
    const scheme = url.protocol.replace(/:$/, '');
    return BLOCKED_KEYWORDS.has(scheme) ? scheme : null;
  } catch {
    return null;
  }
}

/**
 * One csp-violation report of the Reporting API (Content-Type application/reports+json) as a log event: the
 * directive, the blocked origin or keyword, report or enforce, and the page path without query values. The
 * sample, source file, referrer and user agent are dropped: they can carry page or personal data.
 */
export function sanitizeCspReport(input: unknown, host: string): CspViolation | null {
  if (input === null || typeof input !== 'object') return null;
  const { type, body } = input as Record<string, unknown>;
  if (type !== 'csp-violation' || body === null || typeof body !== 'object') return null;
  const { documentURL, effectiveDirective, blockedURL, disposition } = body as Record<string, unknown>;
  if (typeof documentURL !== 'string' || typeof effectiveDirective !== 'string' || !DIRECTIVE.test(effectiveDirective)) return null;
  let document: URL;
  try {
    document = new URL(documentURL);
  } catch {
    return null;
  }
  if (document.host !== host) return null;
  const path = sanitizePath(document.pathname);
  const blocked = blockedOrigin(blockedURL);
  if (path === null || blocked === null) return null;
  return { kind: 'csp', directive: effectiveDirective, blocked, disposition: disposition === 'report' ? 'report' : 'enforce', path };
}
