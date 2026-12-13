import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, trustedTypesReportOnly } from '../src/lib/csp';

const directives = (csp: string) =>
  new Map(csp.split(';').map((part) => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));

describe('contentSecurityPolicy', () => {
  const csp = directives(
    contentSecurityPolicy({ nonce: 'abc', appEnv: 'staging', apiOrigin: 'https://api-staging.example.test' }),
  );

  it('allows scripts only from this host with the response nonce', () => {
    expect(csp.get('script-src')).toEqual(expect.arrayContaining(["'self'", "'nonce-abc'", "'strict-dynamic'"]));
    expect(csp.get('script-src')).not.toContain("'unsafe-inline'");
    expect(csp.get('script-src')).not.toContain("'unsafe-eval'");
    expect(csp.get('style-src')).toEqual(["'self'", "'nonce-abc'", 'https://fonts.googleapis.com']);
    expect(csp.get('style-src')).not.toContain("'unsafe-inline'");
  });

  it('locks down framing, plugins, base and forms', () => {
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('base-uri')).toEqual(["'none'"]);
    expect(csp.get('form-action')).toEqual(["'self'"]);
    expect(csp.has('upgrade-insecure-requests')).toBe(true);
  });

  it('lets the browser call the API and Firebase', () => {
    expect(csp.get('connect-src')).toEqual(
      expect.arrayContaining(["'self'", 'https://api-staging.example.test', 'https://*.googleapis.com']),
    );
  });

  it('frames only reCAPTCHA, plus the Firebase auth domain once sign-in is configured', () => {
    expect(csp.get('frame-src')).toEqual(['https://www.google.com/recaptcha/']);
    const signIn = directives(
      contentSecurityPolicy({ nonce: 'abc', appEnv: 'staging', authDomain: 'aqarati-staging.firebaseapp.com' }),
    );
    expect(signIn.get('frame-src')).toEqual(['https://www.google.com/recaptcha/', 'https://aqarati-staging.firebaseapp.com']);
    expect(() => contentSecurityPolicy({ nonce: 'abc', appEnv: 'staging', authDomain: "x.test 'unsafe-inline'" })).toThrow();
  });

  it('allows eval only for the local dev server', () => {
    const dev = directives(contentSecurityPolicy({ nonce: 'abc', appEnv: 'development', dev: true }));
    expect(dev.get('script-src')).toContain("'unsafe-eval'");
    expect(dev.has('upgrade-insecure-requests')).toBe(false);
  });

  it('refuses an origin that is not a plain https origin', () => {
    expect(() =>
      contentSecurityPolicy({ nonce: 'abc', appEnv: 'staging', apiOrigin: "https://x.test 'unsafe-inline'" }),
    ).toThrow();
  });
  it('matches the architecture policy exactly: Maps, Firebase hosts, media and Google images, report-to csp', () => {
    const policy = contentSecurityPolicy({
      nonce: 'abc',
      appEnv: 'production',
      apiOrigin: 'https://api.example.test',
      mediaOrigin: 'https://media.example.test',
      authDomain: 'aqarati.firebaseapp.com',
    });
    expect(policy.split('; ')).toEqual([
      "default-src 'self'",
      "script-src 'self' 'nonce-abc' 'strict-dynamic' https://www.gstatic.com https://maps.googleapis.com https://www.google.com/recaptcha/",
      "style-src 'self' 'nonce-abc' https://fonts.googleapis.com",
      "connect-src 'self' https://api.example.test https://*.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com https://content-firebaseappcheck.googleapis.com",
      "img-src 'self' data: blob: https://media.example.test https://*.googleapis.com https://*.gstatic.com",
      "font-src 'self' https://fonts.gstatic.com",
      'frame-src https://www.google.com/recaptcha/ https://aqarati.firebaseapp.com',
      "worker-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      'upgrade-insecure-requests',
      'report-to csp',
    ]);
  });

  it('reports Trusted Types violations without enforcing them yet', () => {
    expect(trustedTypesReportOnly()).toBe("require-trusted-types-for 'script'; report-to csp");
  });
});
