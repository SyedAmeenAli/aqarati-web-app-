import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

type Policy = { createScriptURL: (value: string) => string | null; createHTML?: unknown; createScript?: unknown };

/** Runs public/trusted-types.js in a stand-in window and returns the default policy it created. */
function load(): Policy {
  const policies = new Map<string, Policy>();
  const window = {
    location: { origin: 'https://www.example.test' },
    trustedTypes: { createPolicy: (name: string, rules: Policy) => (policies.set(name, rules), rules) },
  };
  runInNewContext(readFileSync(new URL('../public/trusted-types.js', import.meta.url), 'utf8'), {
    window,
    document: { baseURI: 'https://www.example.test/en' },
    URL,
  });
  return policies.get('default')!;
}

describe('Trusted Types default policy', () => {
  const policy = load();

  it('lets the Next.js runtime load its own chunks', () => {
    expect(policy.createScriptURL('/_next/static/chunks/abc.js')).toBe('/_next/static/chunks/abc.js');
    expect(policy.createScriptURL('https://www.example.test/_next/static/chunks/x.js')).toBe('https://www.example.test/_next/static/chunks/x.js');
  });

  it('lets the script hosts of the CSP through (Firebase, reCAPTCHA, Maps)', () => {
    expect(policy.createScriptURL('https://www.gstatic.com/recaptcha/x.js')).not.toBeNull();
    expect(policy.createScriptURL('https://www.google.com/recaptcha/enterprise.js')).not.toBeNull();
    expect(policy.createScriptURL('https://maps.googleapis.com/maps/api/js')).not.toBeNull();
  });

  it('refuses any other script URL, so it is reported', () => {
    for (const value of ['/en/x.js', '/_telemetry', 'https://evil.test/_next/static/x.js', 'https://www.google.com/x.js', 'data:text/javascript,alert(1)', 'javascript:alert(1)']) {
      expect(policy.createScriptURL(value), value).toBeNull();
    }
  });

  it('gives no way to turn a string into HTML or script', () => {
    expect(policy.createHTML).toBeUndefined();
    expect(policy.createScript).toBeUndefined();
  });
});
