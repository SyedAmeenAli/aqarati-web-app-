import { describe, expect, it } from 'vitest';
import config from '../next.config';

describe('next.config security headers', () => {
  it('sends the baseline headers on every path and no Set-Cookie', async () => {
    const rules = (await config.headers?.()) ?? [];
    const all = rules.find((rule) => rule.source === '/:path*');
    const headers = new Map(all?.headers.map(({ key, value }) => [key.toLowerCase(), value]));
    expect(headers.get('strict-transport-security')).toBe('max-age=31536000; includeSubDomains; preload');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(headers.get('permissions-policy')).toBe('camera=(), microphone=(), payment=(), geolocation=(self)');
    expect(headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(headers.has('set-cookie')).toBe(false);
  });

  it('builds a standalone server without the X-Powered-By header', () => {
    expect(config.output).toBe('standalone');
    expect(config.poweredByHeader).toBe(false);
  });
});
