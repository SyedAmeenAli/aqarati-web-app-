import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../app/%5Ftelemetry/route';
import { MAX_BEACON_BYTES, sanitizeBeacon, sanitizePath } from '../src/lib/telemetry';

describe('sanitizePath', () => {
  it('drops the query string and the fragment', () => {
    expect(sanitizePath('/en/properties?phone=96891234567&q=villa#map')).toBe('/en/properties');
    expect(sanitizePath('/ar?x=1')).toBe('/ar');
  });

  it('redacts path segments that look like an email or a phone number', () => {
    expect(sanitizePath('/en/u/someone@example.test/x')).toBe('/en/u/:redacted/x');
    expect(sanitizePath('/en/call/+96891234567')).toBe('/en/call/:redacted');
  });

  it('refuses anything that is not a same-origin path', () => {
    for (const path of ['https://evil.test/x', '//evil.test/x', '/\\evil.test', 'en/x', '', 42, null]) {
      expect(sanitizePath(path)).toBeNull();
    }
  });
});

describe('sanitizeBeacon', () => {
  it('keeps a Web Vital with its name, value and rating', () => {
    expect(sanitizeBeacon({ kind: 'vital', name: 'LCP', value: 1234.5, rating: 'good', path: '/en?a=b', id: 'x' })).toEqual({
      kind: 'vital',
      name: 'LCP',
      value: 1234.5,
      rating: 'good',
      path: '/en',
    });
  });

  it('keeps only the error type, never its message or stack', () => {
    expect(
      sanitizeBeacon({ kind: 'error', name: 'TypeError', message: 'user 96891234567 failed', stack: 'at x', path: '/ar' }),
    ).toEqual({ kind: 'error', name: 'TypeError', path: '/ar' });
  });

  it('refuses unknown kinds, unknown metrics and bad values', () => {
    expect(sanitizeBeacon({ kind: 'pageview', path: '/en' })).toBeNull();
    expect(sanitizeBeacon({ kind: 'vital', name: 'EMAIL', value: 1, path: '/en' })).toBeNull();
    expect(sanitizeBeacon({ kind: 'vital', name: 'CLS', value: Number.NaN, path: '/en' })).toBeNull();
    expect(sanitizeBeacon({ kind: 'error', name: 'not a type name', path: '/en' })).toBeNull();
    expect(sanitizeBeacon('text')).toBeNull();
  });
});

describe('POST /_telemetry', () => {
  afterEach(() => vi.restoreAllMocks());

  const post = (body: string) =>
    POST(new Request('https://www.example.test/_telemetry', { method: 'POST', body }));

  it('logs the sanitised event and answers 204 without a cookie', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const response = await post(JSON.stringify({ kind: 'vital', name: 'INP', value: 80, path: '/en/properties?email=a@b.test' }));
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toMatchObject({ severity: 'INFO', event: { kind: 'vital', name: 'INP', path: '/en/properties' } });
    expect(line).not.toContain('email');
    expect(line).not.toContain('a@b.test');
  });

  it('answers 400 to an invalid beacon and logs nothing', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect((await post('not json')).status).toBe(400);
    expect((await post(JSON.stringify({ kind: 'vital', name: 'LCP', value: 1, path: 'https://evil.test' }))).status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });

  it('logs a client error type for Error Reporting, without message or stack', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const response = await post(
      JSON.stringify({ kind: 'error', name: 'TypeError', message: 'call 96891234567', stack: 'at x', path: '/ar?q=1' }),
    );
    expect(response.status).toBe(204);
    const line = String(log.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toEqual({
      severity: 'ERROR',
      '@type': 'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent',
      message: 'TypeError in the browser at /ar',
      event: { kind: 'error', name: 'TypeError', path: '/ar' },
    });
  });

  it('answers 413 from Content-Length before reading the body', async () => {
    const request = new Request('https://www.example.test/_telemetry', {
      method: 'POST',
      body: '{}',
      headers: { 'content-length': String(MAX_BEACON_BYTES + 1) },
    });
    expect((await POST(request)).status).toBe(413);
  });

  it('answers 413 to a beacon larger than the limit', async () => {
    const big = JSON.stringify({ kind: 'error', name: 'Error', path: `/${'a'.repeat(MAX_BEACON_BYTES)}` });
    expect((await post(big)).status).toBe(413);
  });
});

describe('POST /_telemetry: CSP reports (Reporting API)', () => {
  afterEach(() => vi.restoreAllMocks());

  const report = (body: Record<string, unknown>, url = 'https://www.example.test/en/properties?phone=96891234567') => ({
    type: 'csp-violation',
    age: 10,
    url,
    user_agent: 'Mozilla/5.0',
    body: {
      documentURL: url,
      blockedURL: 'https://evil.test/x.js?token=secret',
      effectiveDirective: 'script-src-elem',
      disposition: 'enforce',
      sample: 'alert(document.cookie)',
      sourceFile: 'https://www.example.test/en?x=1',
      ...body,
    },
  });
  const postReports = (reports: unknown) =>
    POST(
      new Request('https://www.example.test/_telemetry', {
        method: 'POST',
        body: JSON.stringify(reports),
        headers: { 'content-type': 'application/reports+json' },
      }),
    );

  it('logs each violation with type csp, the directive, the blocked origin and the page path only', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const response = await postReports([report({}), report({ blockedURL: 'inline', effectiveDirective: 'style-src-attr', disposition: 'report' }, 'https://www.example.test/ar')]);
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toBeNull();
    const lines = log.mock.calls.map((call) => JSON.parse(String(call[0])));
    expect(lines).toEqual([
      { severity: 'WARNING', type: 'csp', message: 'web csp violation', event: { kind: 'csp', directive: 'script-src-elem', blocked: 'https://evil.test', disposition: 'enforce', path: '/en/properties' } },
      { severity: 'WARNING', type: 'csp', message: 'web csp violation', event: { kind: 'csp', directive: 'style-src-attr', blocked: 'inline', disposition: 'report', path: '/ar' } },
    ]);
    const all = JSON.stringify(lines);
    for (const secret of ['96891234567', 'token=secret', 'document.cookie', 'Mozilla', 'x=1']) expect(all).not.toContain(secret);
  });

  it('logs a Trusted Types report from the report-only policy', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await postReports([report({ blockedURL: 'trusted-types-sink', effectiveDirective: 'require-trusted-types-for', disposition: 'report' })]);
    expect(JSON.parse(String(log.mock.calls[0]?.[0])).event).toMatchObject({ directive: 'require-trusted-types-for', blocked: 'trusted-types-sink' });
  });

  it('logs only known keywords or an origin as the blocked resource', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect((await postReports([report({ blockedURL: 'call me on whatsapp' })])).status).toBe(400);
    expect((await postReports([report({ blockedURL: 'someword' })])).status).toBe(400);
    expect((await postReports([report({ blockedURL: 'data:text/html,secret' })])).status).toBe(204);
    expect(JSON.parse(String(log.mock.calls[0]?.[0])).event.blocked).toBe('data');
  });

  it('ignores other report types and refuses a batch with nothing usable', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect((await postReports([{ type: 'deprecation', url: 'https://www.example.test/en', body: {} }])).status).toBe(400);
    expect((await postReports([report({ effectiveDirective: 'not a directive!' })])).status).toBe(400);
    expect((await postReports([report({}, 'https://evil.test/x')])).status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });

  it('keeps at most 10 reports of one batch', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect((await postReports(Array.from({ length: 15 }, () => report({})))).status).toBe(204);
    expect(log).toHaveBeenCalledTimes(10);
  });

  it('marks a Web Vital line with type vitals', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await POST(new Request('https://www.example.test/_telemetry', { method: 'POST', body: JSON.stringify({ kind: 'vital', name: 'LCP', value: 1200, path: '/ar' }) }));
    expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toMatchObject({ type: 'vitals' });
  });
});
