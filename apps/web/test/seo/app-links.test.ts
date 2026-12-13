import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_LINK_PATHS, appleAppSiteAssociation, assetLinks, appLinkResponse } from '../../src/features/seo/app-links';

afterEach(() => vi.restoreAllMocks());

const IOS = { IOS_APP_ID: 'ABCDE12345.om.aqarati.app' };
const FP = Array.from({ length: 32 }, (_, i) => (i * 7).toString(16).padStart(2, '0').toUpperCase()).join(':');
const FP2 = Array.from({ length: 32 }, () => 'AB').join(':');
const ANDROID = { ANDROID_APP_PACKAGE: 'om.aqarati.app', ANDROID_CERT_SHA256: `${FP},${FP2}` };

describe('apple-app-site-association', () => {
  it('lists only the app-link paths, for /en and /ar, plus /invite/*', () => {
    const aasa = appleAppSiteAssociation(IOS);
    expect(aasa).toEqual({ applinks: { details: [{ appIDs: ['ABCDE12345.om.aqarati.app'], components: expect.any(Array) }] } });
    const paths = aasa!.applinks.details[0]!.components.map((c) => c['/']);
    expect(APP_LINK_PATHS).toEqual(['properties/*/*', 'professionals/*/*', 'projects/*/*', 'maintenance/providers/*/*', 'brokers/*/*', 'viewings/*', 'bookings/*',
      'engagements/*', 'reviews/*', 'workspace/listings/*', 'workspace/projects/*', 'verification', 'notifications']);
    expect(paths).toEqual([...APP_LINK_PATHS.map((p) => `/en/${p}`), ...APP_LINK_PATHS.map((p) => `/ar/${p}`), '/invite/*']);
    for (const path of paths) expect(path).not.toMatch(/sign-in|signup|account|search|api/);
  });

  it('is null when IOS_APP_ID is missing or not TEAMID.bundle.id', () => {
    for (const value of [undefined, '', 'om.aqarati.app', 'abcde12345.om.aqarati.app', 'ABCDE12345.', 'ABCDE12345.om/x']) {
      expect(appleAppSiteAssociation({ IOS_APP_ID: value }), String(value)).toBeNull();
    }
  });
});

describe('assetlinks.json', () => {
  it('names the Android package and every release fingerprint', () => {
    expect(assetLinks(ANDROID)).toEqual([
      { relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'om.aqarati.app', sha256_cert_fingerprints: [FP, FP2] } },
    ]);
  });

  it('is null when the package or a fingerprint is missing or malformed', () => {
    for (const env of [{}, { ANDROID_APP_PACKAGE: 'om.aqarati.app' }, { ANDROID_CERT_SHA256: FP }, { ...ANDROID, ANDROID_APP_PACKAGE: 'Om..x' },
      { ...ANDROID, ANDROID_CERT_SHA256: `${FP},` }, { ...ANDROID, ANDROID_CERT_SHA256: FP.toLowerCase() }, { ...ANDROID, ANDROID_CERT_SHA256: 'AB:CD' }]) {
      expect(assetLinks(env), JSON.stringify(env)).toBeNull();
    }
  });
});

describe('app-link responses', () => {
  it('serve JSON as application/json, cached like public pages', async () => {
    const response = appLinkResponse(assetLinks(ANDROID), 300);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=300');
    expect(JSON.parse(await response.text())).toEqual(assetLinks(ANDROID));
  });

  it('answer 404 with no body (never invalid JSON) when the settings are missing: AASA 404 while assetlinks is served', async () => {
    const env = { ...ANDROID };
    const aasa = appLinkResponse(appleAppSiteAssociation(env), 300);
    expect(aasa.status).toBe(404);
    expect(await aasa.text()).toBe('');
    expect(aasa.headers.get('cache-control')).toBe('private, no-store');
    expect(appLinkResponse(assetLinks(env), 300).status).toBe(200);
  });
});

describe('app-link settings warnings', () => {
  it('warn once per setting, so a bad iOS value never hides a bad Android value', async () => {
    vi.resetModules();
    const fresh = await import('../../src/features/seo/app-links');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fresh.appleAppSiteAssociation({ IOS_APP_ID: 'bad' });
    fresh.appleAppSiteAssociation({ IOS_APP_ID: 'bad' });
    fresh.assetLinks({ ANDROID_APP_PACKAGE: 'Bad..x', ANDROID_CERT_SHA256: FP });
    const messages = warn.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((m) => m.includes('IOS_APP_ID'))).toHaveLength(1);
    expect(messages.filter((m) => m.includes('ANDROID'))).toHaveLength(1);
  });
});

describe('app-link responses outside production', () => {
  it('carry X-Robots-Tag noindex when not indexable', () => {
    expect(appLinkResponse(assetLinks(ANDROID), 300, false).headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(appLinkResponse(assetLinks(ANDROID), 300, true).headers.get('x-robots-tag')).toBeNull();
  });
});
