import type { BrowserContext, Request, Route } from '@playwright/test';

// Stand-ins for Firebase Authentication and the Aqarati API inside the browser, so the session pages run for real
// against the deployed (or local) web app with synthetic data only. Every answer carries CORS headers for the
// page's origin, as the real services do.

export const USER = { email: 'sample.buyer@example.test', password: 'correct-horse-battery', uid: 'uid-sample-1' };
export const DISABLED_EMAIL = 'sample.suspended@example.test';
/** The customer tenant of the local server (playwright.config.ts); a deployed environment has its own. */
export const LOCAL_TENANT = 'customer-e2e';

type Me = {
  user: Record<string, unknown> & { first_name: string; last_name: string; account_state: string };
  roles: string[];
  role_grants: unknown[];
  workspace: { kind: string; business_available: boolean };
  organizations: unknown[];
};

export function me(overrides: { state?: string; business?: boolean; first?: string; last?: string } = {}): Me {
  const business = overrides.business ?? false;
  return {
    user: {
      id: '0192a1b2-c3d4-7e5f-8a6b-000000000101',
      email: USER.email,
      phone: '+96890000101',
      phone_verified: overrides.state !== 'otp_pending',
      first_name: overrides.first ?? 'Sample',
      last_name: overrides.last ?? 'Buyer',
      preferred_locale: 'en',
      account_state: overrides.state ?? 'active',
      created_at: '2026-11-01T08:00:00Z',
    },
    roles: business ? ['buyer', 'seller'] : ['buyer'],
    role_grants: business
      ? [{ id: '0192a1b2-c3d4-7e5f-8a6b-000000000102', role: 'seller', role_subtype: 'agent', state: 'approved', rejection_reason: null, organization_id: null }]
      : [],
    workspace: { kind: business ? 'business' : 'buyer', business_available: business },
    organizations: [],
  };
}

export const apiError = (status: number, code: string) => ({
  status,
  body: { error: { code, message: code, request_id: `req-${code.toLowerCase()}`, details: [] } },
});

type Answer = { status: number; body: unknown };

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** An unsigned token in the ID token's shape: the SDK reads its claims; only the API would check the signature. */
function idToken(serial: number, tenant: string) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://securetoken.google.com/aqarati-e2e',
    aud: 'aqarati-e2e',
    auth_time: now,
    user_id: USER.uid,
    sub: USER.uid,
    iat: now,
    exp: now + 3600,
    email: USER.email,
    email_verified: true,
    firebase: { identities: { email: [USER.email] }, sign_in_provider: 'password', tenant },
    serial,
  };
  return `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url(claims)}.e2e`;
}

const CORS = (request: Request, origin: string) => ({
  'access-control-allow-origin': request.headers()['origin'] ?? origin,
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE',
  'access-control-expose-headers': 'X-Request-ID, Retry-After',
  'content-type': 'application/json',
});

/**
 * Answers every API call a stand-in does not handle itself, so a page under test never sends its synthetic token to
 * a real API (a deployed environment would end the session with 401). Install it before the stand-in's own routes:
 * Playwright tries the routes added last first. The pages' background calls get empty answers; anything else 404.
 */
export async function answerOtherApiCalls(context: BrowserContext, origin: string) {
  await context.route(/^https:\/\/[^/]+\/api\/v1\//, async (route) => {
    const request = route.request();
    const headers = CORS(request, origin);
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
    const ok = (body: unknown) => route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
    if (request.method() === 'GET' && path === '/app/config') return ok({ min_supported_version: null, min_web_build: '0', flags: FLAGS });
    if (request.method() === 'GET' && path === '/notifications') return ok({ items: [], next_cursor: null, unread_count: 0 });
    if (request.method() === 'GET' && path === '/properties') return ok({ items: [], next_cursor: null, truncated: false });
    return route.fulfill({ status: 404, headers, body: JSON.stringify(apiError(404, 'NOT_FOUND').body) });
  });
}

/** Every module on, as staging. */
export const FLAGS = {
  modules: { properties: true, development_building: true, aqarati_broker: true, maintenance: true, loan_calculator: true },
  browse_without_login: true,
  ad_placements: [],
};

export class FakeBackend {
  /** Answers of GET /me, in order; the last one repeats. */
  meAnswers: Answer[] = [{ status: 200, body: me() }];
  minWebBuild: string | null = '0';
  /** The flags of GET /app/config (none by default; the social sign-in tests turn apple_sign_in on). */
  flags: Record<string, unknown> = {};
  /** The tenant the page signed in to (from Firebase's request). */
  tenant: string | undefined;
  refreshes = 0;
  readonly apiRequests: Request[] = [];
  private tokens = 0;

  constructor(private readonly origin: string) {}

  protected headers(request: Request) {
    return CORS(request, this.origin);
  }

  protected async answer(route: Route, status: number, body: unknown) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: this.headers(request) });
    return route.fulfill({ status, headers: this.headers(request), body: body === undefined ? '' : JSON.stringify(body) });
  }

  async install(context: BrowserContext) {
    await answerOtherApiCalls(context, this.origin);
    // Build files, fonts, the brand mark and telemetry are kept off the network by e2e/support/test.ts.
    await context.route('https://identitytoolkit.googleapis.com/**', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
      const body = (request.postDataJSON() ?? {}) as { email?: string; password?: string; tenantId?: string };
      const url = request.url();
      if (url.includes('accounts:signInWithPassword')) {
        this.tenant = body.tenantId;
        // Firebase answers USER_DISABLED for a disabled (suspended) user whatever the password.
        if (body.email === DISABLED_EMAIL) return this.answer(route, 400, { error: { code: 400, message: 'USER_DISABLED' } });
        if (body.email !== USER.email) return this.answer(route, 400, { error: { code: 400, message: 'EMAIL_NOT_FOUND' } });
        if (body.password !== USER.password) return this.answer(route, 400, { error: { code: 400, message: 'INVALID_PASSWORD' } });
        return this.answer(route, 200, {
          kind: 'identitytoolkit#VerifyPasswordResponse',
          localId: USER.uid,
          email: USER.email,
          displayName: '',
          idToken: idToken(++this.tokens, body.tenantId ?? ''),
          registered: true,
          refreshToken: 'refresh-sample',
          expiresIn: '3600',
        });
      }
      if (url.includes('accounts:lookup')) {
        return this.answer(route, 200, {
          kind: 'identitytoolkit#GetAccountInfoResponse',
          users: [
            {
              localId: USER.uid,
              email: USER.email,
              emailVerified: true,
              providerUserInfo: [{ providerId: 'password', email: USER.email, federatedId: USER.email, rawId: USER.email }],
              passwordUpdatedAt: 1762000000000,
              validSince: '1762000000',
              lastLoginAt: String(Date.now()),
              createdAt: '1762000000000',
              tenantId: this.tenant,
            },
          ],
        });
      }
      return this.answer(route, 400, { error: { code: 400, message: 'OPERATION_NOT_ALLOWED' } });
    });

    await context.route('https://securetoken.googleapis.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return this.answer(route, 204, undefined);
      this.refreshes++;
      const token = idToken(++this.tokens, this.tenant ?? '');
      return this.answer(route, 200, {
        access_token: token,
        expires_in: '3600',
        token_type: 'Bearer',
        refresh_token: 'refresh-sample',
        id_token: token,
        user_id: USER.uid,
        project_id: 'aqarati-e2e',
      });
    });

    await context.route(/\/api\/v1\/(me|app\/config)(\?.*)?$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return this.answer(route, 204, undefined);
      this.apiRequests.push(request);
      if (request.url().includes('/app/config')) {
        return this.answer(route, 200, { min_supported_version: null, min_web_build: this.minWebBuild, flags: this.flags });
      }
      const next = this.meAnswers.length > 1 ? this.meAnswers.shift()! : this.meAnswers[0]!;
      return this.answer(route, next.status, next.body);
    });
  }

  /** The GET /me requests the page sent. */
  meRequests() {
    return this.apiRequests.filter((request) => new URL(request.url()).pathname.endsWith('/me'));
  }
}
