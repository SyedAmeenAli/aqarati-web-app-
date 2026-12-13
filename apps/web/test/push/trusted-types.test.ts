import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// Registering the web push worker passes a script URL to navigator.serviceWorker.register, a Trusted Types sink:
// the default policy (public/trusted-types.js) lets exactly that file through, so no report is sent.
type Policy = { createScriptURL: (value: string) => string | null };

function load(): Policy {
  const policies = new Map<string, Policy>();
  const window = {
    location: { origin: 'https://www.example.test' },
    trustedTypes: { createPolicy: (name: string, rules: Policy) => (policies.set(name, rules), rules) },
  };
  runInNewContext(readFileSync(new URL('../../public/trusted-types.js', import.meta.url), 'utf8'), {
    window,
    document: { baseURI: 'https://www.example.test/en' },
    URL,
  });
  return policies.get('default')!;
}

describe('Trusted Types: web push worker', () => {
  const policy = load();

  it('lets the site root worker through', () => {
    expect(policy.createScriptURL('/firebase-messaging-sw.js')).toBe('/firebase-messaging-sw.js');
    expect(policy.createScriptURL('https://www.example.test/firebase-messaging-sw.js')).toBe('https://www.example.test/firebase-messaging-sw.js');
  });

  it('refuses the same name anywhere else', () => {
    for (const value of ['/en/firebase-messaging-sw.js', '/firebase-messaging-sw.jsx', 'https://evil.test/firebase-messaging-sw.js', '/firebase-messaging-sw.js/x']) {
      expect(policy.createScriptURL(value), value).toBeNull();
    }
  });
});
