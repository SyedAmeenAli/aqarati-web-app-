// Content-Security-Policy of every page (architecture 130.1): a new nonce per response. Firebase, App Check, Google
// Maps, reCAPTCHA and the Firebase auth domain (frame-src, once sign-in is configured) are allowed. Violations go to
// the csp reporting endpoint (Reporting-Endpoints, set by proxy.ts), which is /_telemetry.
export interface CspOptions {
  nonce: string;
  appEnv: string;
  /** Browser-facing API origin, for example https://api-staging.<domain>. */
  apiOrigin?: string;
  /** Public media origin (listing images). */
  mediaOrigin?: string;
  /** Firebase auth domain (a host name), whose frame the SDK may open. */
  authDomain?: string;
  /** next dev only: React needs eval for its debugging tools. */
  dev?: boolean;
}

// A demo build served on localhost (DEMO_BACKEND=1) may use http://localhost for its own origin.
const ORIGIN = process.env.DEMO_BACKEND === '1' ? /^(https:\/\/[a-z0-9.-]+|http:\/\/localhost)(:[0-9]+)?$/ : /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/;

function origins(...values: (string | undefined)[]): string[] {
  return values.filter((value): value is string => {
    if (!value) return false;
    if (!ORIGIN.test(value)) throw new Error(`Not an https origin: ${value}`);
    return true;
  });
}

export function contentSecurityPolicy({ nonce, appEnv, apiOrigin, mediaOrigin, authDomain, dev = false }: CspOptions): string {
  const directives: [string, ...string[]][] = [
    ['default-src', "'self'"],
    [
      'script-src',
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      'https://www.gstatic.com',
      'https://maps.googleapis.com',
      'https://www.google.com/recaptcha/',
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    // Google Maps injects its styles with the nonce of the page's first <style nonce> (app/[locale]/layout.tsx) and
    // loads its font stylesheets from fonts.googleapis.com, the font files from fonts.gstatic.com.
    ['style-src', "'self'", ...(dev ? ["'unsafe-inline'"] : [`'nonce-${nonce}'`]), 'https://fonts.googleapis.com'],
    [
      'connect-src',
      "'self'",
      ...origins(apiOrigin),
      'https://*.googleapis.com',
      'https://firebaseinstallations.googleapis.com',
      'https://fcmregistrations.googleapis.com',
      'https://content-firebaseappcheck.googleapis.com',
    ],
    ['img-src', "'self'", 'data:', 'blob:', ...origins(mediaOrigin), 'https://*.googleapis.com', 'https://*.gstatic.com'],
    ['font-src', "'self'", 'https://fonts.gstatic.com'],
    ['frame-src', 'https://www.google.com/recaptcha/', ...origins(authDomain && `https://${authDomain}`)],
    ['worker-src', "'self'"],
    ['object-src', "'none'"],
    ['base-uri', "'none'"],
    ['form-action', "'self'"],
    ['frame-ancestors', "'none'"],
  ];
  if (appEnv === 'staging' || appEnv === 'production') directives.push(['upgrade-insecure-requests']);
  directives.push(['report-to', CSP_REPORT_GROUP]);
  return directives.map((parts) => parts.join(' ')).join('; ');
}

/** The reporting group of both policies; proxy.ts names its endpoint in Reporting-Endpoints. */
export const CSP_REPORT_GROUP = 'csp';

/** Trusted Types, reported but not enforced yet (architecture 130.1: report-only first). */
export function trustedTypesReportOnly(): string {
  return `require-trusted-types-for 'script'; report-to ${CSP_REPORT_GROUP}`;
}
