import { describe, expect, it } from 'vitest';
import { safePushLink } from '../../src/features/push/link';
import { loadWorker, ORIGIN } from './worker-context';

// One table for both guards: the page's (toasts) and the worker's (notification clicks). Only the site's own origin
// is opened; anything else opens the notifications page.
const INBOX = `${ORIGIN}/notifications`;
const CASES: [unknown, string][] = [
  [`${ORIGIN}/en/viewings/0192a1b2-c3d4-7e5f-8a6b-000000007100`, `${ORIGIN}/en/viewings/0192a1b2-c3d4-7e5f-8a6b-000000007100`],
  [`${ORIGIN}/ar/notifications`, `${ORIGIN}/ar/notifications`],
  ['/en/verification', `${ORIGIN}/en/verification`],
  [`${ORIGIN}/en/workspace/listings/x?from=push#top`, `${ORIGIN}/en/workspace/listings/x?from=push#top`],
  ['https://evil.example.test/en/verification', INBOX],
  ['https://www.example.test.evil.example/en', INBOX],
  ['http://www.example.test/en/verification', INBOX],
  ['https://www.example.test:8443/en', INBOX],
  ['//evil.example.test/en', INBOX],
  ['/\\evil.example.test/en', INBOX],
  ['https://user@www.example.test/en', INBOX],
  ['javascript:alert(1)', INBOX],
  ['data:text/html,hi', INBOX],
  ['aqarati://viewings/0192a1b2-c3d4-7e5f-8a6b-000000007100', INBOX],
  ['http://[', INBOX],
  ['', INBOX],
  [null, INBOX],
  [undefined, INBOX],
  [42, INBOX],
  [{ href: `${ORIGIN}/en` }, INBOX],
];

describe('push link guard (page)', () => {
  it.each(CASES)('%s → %s', (link, expected) => {
    expect(safePushLink(link, ORIGIN)).toBe(expected);
  });
});

describe('push link guard (service worker)', () => {
  const { guard } = loadWorker();

  it('is defined by the worker', () => {
    expect(typeof guard).toBe('function');
  });

  it.each(CASES)('%s → %s', (link, expected) => {
    expect(guard(link, ORIGIN)).toBe(expected);
  });
});
