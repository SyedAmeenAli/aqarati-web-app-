import { describe, expect, it, vi } from 'vitest';
import {
  createCallerCheck,
  handleRevalidate,
  isRevalidatePath,
  MAX_PATHS,
  parseRevalidateBody,
  type IdTokenVerifier,
} from '../../src/features/seo/revalidate';

const SELF = 'https://aqarati-web-123.me-central1.run.app';
const JOBS = 'jobs-sa@example-project.iam.gserviceaccount.com';
const env = { WEB_SELF_URL: SELF, JOBS_SA_EMAIL: JOBS };

describe('revalidation paths', () => {
  it('accepts locale pages, sitemap files and the sitemap index', () => {
    for (const path of ['/en', '/ar', '/en/properties', '/ar/properties/0192a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b/sea-view_villa.2~x',
      '/en/maintenance/providers/abc/def', '/sitemaps/property-en.xml', '/sitemaps/broker-ar-2.xml', '/sitemap.xml']) {
      expect(isRevalidatePath(path), path).toBe(true);
    }
  });

  it('refuses dot segments, full URLs, other locales, queries and anything else', () => {
    for (const path of ['/../etc', '/en/../etc', '/en/./x', '/en/..', 'https://evil.example/en', '//evil.example/en', '/fr/x', '/en/', '/en//x',
      '/en/x?y=1', '/en/x#y', '/en/%2e%2e', '/sitemaps/property-en.xml.gz', '/sitemaps/Property-en.xml', '/sitemaps/property-en-x.xml',
      '/sitemap.xml/', '/api/revalidate', '', 'en', '/en/a b', `/en/${'a'.repeat(2048)}`]) {
      expect(isRevalidatePath(path), path).toBe(false);
    }
  });

  it('takes { paths } with 1 to 100 valid strings, else null', () => {
    expect(MAX_PATHS).toBe(100);
    expect(parseRevalidateBody({ paths: ['/en'] })).toEqual(['/en']);
    expect(parseRevalidateBody({ paths: Array.from({ length: 100 }, () => '/en') })).toHaveLength(100);
    expect(parseRevalidateBody({ paths: Array.from({ length: 101 }, () => '/en') })).toBeNull();
    expect(parseRevalidateBody({ paths: [] })).toBeNull();
    expect(parseRevalidateBody({ paths: ['/en', '/../etc'] })).toBeNull();
    expect(parseRevalidateBody({ paths: ['https://www.example.test/en'] })).toBeNull();
    expect(parseRevalidateBody({ paths: [1] })).toBeNull();
    expect(parseRevalidateBody({ paths: '/en' })).toBeNull();
    expect(parseRevalidateBody({ paths: ['/en'], extra: true })).toBeNull();
    expect(parseRevalidateBody(null)).toBeNull();
    expect(parseRevalidateBody(['/en'])).toBeNull();
  });
});

function verifier(payload: Record<string, unknown> | 'throw') {
  return {
    verify: vi.fn(async (_token: string, audience: string) => {
      if (payload === 'throw') throw new Error('bad token');
      if (audience !== payload.aud) throw new Error('wrong audience');
      return payload;
    }),
  } satisfies IdTokenVerifier;
}

const good = { aud: SELF, email: JOBS, email_verified: true };

describe('caller check (Google OIDC token of jobs-sa for this service)', () => {
  it('accepts a verified token of jobs-sa whose audience is WEB_SELF_URL', async () => {
    const check = verifier(good);
    await expect(createCallerCheck({ verifier: check, env })(`Bearer tok`)).resolves.toBe(true);
    expect(check.verify).toHaveBeenCalledWith('tok', SELF);
  });

  it('refuses another service account, another audience, an unverified email, a bad signature and a missing token', async () => {
    const cases: [Record<string, unknown> | 'throw', string | null][] = [
      [{ ...good, email: 'other-sa@example-project.iam.gserviceaccount.com' }, 'Bearer tok'],
      [{ ...good, email: JOBS.toUpperCase() }, 'Bearer tok'],
      [{ ...good, aud: 'https://other.run.app' }, 'Bearer tok'],
      [{ ...good, email_verified: false }, 'Bearer tok'],
      [{ ...good, email_verified: 'true' }, 'Bearer tok'],
      [{ aud: SELF }, 'Bearer tok'],
      ['throw', 'Bearer tok'],
      [good, null],
      [good, ''],
      [good, 'Bearer '],
      [good, 'Basic tok'],
      [good, 'tok'],
    ];
    for (const [payload, header] of cases) {
      await expect(createCallerCheck({ verifier: verifier(payload), env })(header), JSON.stringify([payload, header])).resolves.toBe(false);
    }
  });

  it('refuses everything when WEB_SELF_URL or JOBS_SA_EMAIL is missing or malformed', async () => {
    for (const bad of [{}, { WEB_SELF_URL: SELF }, { JOBS_SA_EMAIL: JOBS }, { ...env, WEB_SELF_URL: 'http://x.run.app' }, { ...env, WEB_SELF_URL: `${SELF}/api` }, { ...env, JOBS_SA_EMAIL: 'x' }]) {
      const check = verifier({ ...good, aud: bad.WEB_SELF_URL });
      await expect(createCallerCheck({ verifier: check, env: bad })('Bearer tok')).resolves.toBe(false);
      expect(check.verify).not.toHaveBeenCalled();
    }
  });
});

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${SELF}/api/revalidate`, {
    method: 'POST',
    headers: { authorization: 'Bearer tok', 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function deps(allowed = true) {
  return { allowed: vi.fn(async () => allowed), revalidate: vi.fn(), log: vi.fn() };
}

describe('POST /api/revalidate', () => {
  it('revalidates each path, answers 204 and logs the count only', async () => {
    const d = deps();
    const response = await handleRevalidate(post({ paths: ['/en/properties', '/sitemaps/property-en.xml'] }), d);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(d.revalidate).toHaveBeenCalledWith(['/en/properties', '/sitemaps/property-en.xml']);
    expect(d.log).toHaveBeenCalledWith({ path_count: 2 });
    expect(JSON.stringify(d.log.mock.calls)).not.toContain('/en');
  });

  it('answers 401 with no body and reads nothing when the caller check fails', async () => {
    const d = deps(false);
    const response = await handleRevalidate(post({ paths: ['/en'] }), d);
    expect(response.status).toBe(401);
    expect(await response.text()).toBe('');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(d.revalidate).not.toHaveBeenCalled();
    expect(d.allowed).toHaveBeenCalledWith('Bearer tok');
  });

  it('answers 400 with no body to a bad body: 101 paths, /../etc, a full URL, not JSON, not JSON content, too large', async () => {
    const bodies: [unknown, Record<string, string>?][] = [
      [{ paths: Array.from({ length: 101 }, () => '/en') }],
      [{ paths: ['/../etc'] }],
      [{ paths: ['https://www.example.test/en'] }],
      ['{not json'],
      [{ paths: ['/en'] }, { 'content-type': 'text/plain' }],
      [{ paths: ['/en'], pad: 'x'.repeat(70_000) }],
    ];
    for (const [body, headers] of bodies) {
      const d = deps();
      const response = await handleRevalidate(post(body, headers), d);
      expect(response.status).toBe(400);
      expect(await response.text()).toBe('');
      expect(d.revalidate).not.toHaveBeenCalled();
    }
  });
});
