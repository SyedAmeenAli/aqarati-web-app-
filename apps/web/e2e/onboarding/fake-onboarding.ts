import type { BrowserContext, Request, Route } from '@playwright/test';
import { FakeBackend } from '../session/fake-backend';

// The sign-up, phone and invitation parts of Firebase Authentication and the Aqarati API, on top of the session
// stand-ins (../session/fake-backend.ts). Synthetic data only.

export const NEW_PASSWORD = 'Harbour2026';
export const TAKEN_EMAIL = 'sample.taken@example.test';
export const CODE = '246810';
export const INVITE_TOKEN = 'SampleInvitationToken_0123456789abcdefghijk';
export const INVITE_EMAIL = 'sample.provider@example.test';

export const WILAYAT = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000201', name_en: 'Muscat', name_ar: 'مسقط' };
export const AREA = { id: '0192a1b2-c3d4-7e5f-8a6b-000000000301', name_en: 'Qurum', name_ar: 'القرم' };
const LOCATIONS = {
  governorates: [
    {
      id: '0192a1b2-c3d4-7e5f-8a6b-000000000101',
      name_en: 'Muscat Governorate',
      name_ar: 'محافظة مسقط',
      wilayats: [{ ...WILAYAT, areas: [AREA] }],
    },
  ],
};

type Answer = { status: number; body: unknown; headers?: Record<string, string> };

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** An unsigned token in the ID token's shape for the new user (only the API would check the signature). */
function idToken(uid: string, email: string, tenant: string) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://securetoken.google.com/aqarati-e2e',
    aud: 'aqarati-e2e',
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    email,
    email_verified: false,
    firebase: { identities: { email: [email] }, sign_in_provider: 'password', tenant },
  };
  return `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url(claims)}.e2e`;
}

function claims(token: string): { user_id?: string; email?: string } {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { user_id?: string; email?: string };
  } catch {
    return {};
  }
}

export function newMe(options: { state: 'otp_pending' | 'active'; email: string; grant?: { role: string; role_subtype: string | null } }) {
  return {
    user: {
      id: '0192a1b2-c3d4-7e5f-8a6b-000000000901',
      email: options.email,
      phone: '+96891234567',
      phone_verified: options.state === 'active',
      first_name: 'Sample',
      last_name: 'Person',
      preferred_locale: 'en',
      account_state: options.state,
      created_at: '2026-12-01T08:00:00Z',
    },
    roles: options.grant ? ['buyer', options.grant.role] : ['buyer'],
    role_grants: options.grant
      ? [{ id: '0192a1b2-c3d4-7e5f-8a6b-000000000902', ...options.grant, state: 'draft', rejection_reason: null, organization_id: null }]
      : [],
    workspace: { kind: 'buyer', business_available: false },
    organizations: [],
  };
}

const error = (status: number, code: string, details: unknown[] = [], headers?: Record<string, string>): Answer => ({
  status,
  body: { error: { code, message: code, request_id: `req-${code.toLowerCase()}`, details } },
  headers,
});

/** The password list, fetched once per worker: staging allows 300 requests a minute per address (Cloud Armor). */
let passwordList: { status: number; headers: Record<string, string>; body: Buffer } | undefined;

export class OnboardingBackend extends FakeBackend {
  /** Firebase accounts:signUp requests (email, tenant): never the password. */
  readonly firebaseSignUps: { email: string; tenantId?: string }[] = [];
  readonly oobRequests: { requestType: string; email?: string }[] = [];
  deletedUsers = 0;
  /** API requests of this file's routes, in order. */
  readonly calls: Request[] = [];
  /** Answers queued per route key (for example 'POST /auth/sign-up'); otherwise the default answer. */
  readonly queued = new Map<string, Answer[]>();
  /** The grant GET /me shows after sign-up (business paths). */
  grant: { role: string; role_subtype: string | null } | undefined;
  private email = '';
  private signUpTenant: string | undefined;
  private verified = false;

  constructor(private readonly webOrigin: string) {
    super(webOrigin);
  }

  queue(key: string, ...answers: Answer[]) {
    this.queued.set(key, [...(this.queued.get(key) ?? []), ...answers]);
  }

  callsTo(key: string) {
    return this.calls.filter((request) => `${request.method()} ${new URL(request.url()).pathname.replace(/^.*\/api\/v1/, '')}` === key);
  }

  private cors(request: Request, extra: Record<string, string> = {}) {
    return {
      'access-control-allow-origin': request.headers()['origin'] ?? this.webOrigin,
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, DELETE',
      'access-control-expose-headers': 'X-Request-ID, Retry-After',
      'content-type': 'application/json',
      ...extra,
    };
  }

  private reply(route: Route, { status, body, headers }: Answer) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: this.cors(request) });
    // Status 0: the connection fails (no answer at all).
    if (status === 0) return route.abort('connectionfailed');
    return route.fulfill({ status, headers: this.cors(request, headers), body: body === undefined ? '' : JSON.stringify(body) });
  }

  private me() {
    return { status: 200, body: newMe({ state: this.verified ? 'active' : 'otp_pending', email: this.email, grant: this.grant }) };
  }

  override async install(context: BrowserContext) {
    await super.install(context);

    // Fewer requests to the web host: the list once per worker (telemetry: e2e/support/test.ts).
    await context.route(/\/password-blocklist\/[^/]+\.txt$/, async (route) => {
      if (!passwordList) {
        const response = await route.fetch();
        const file = { status: response.status(), headers: response.headers(), body: await response.body() };
        if (!response.ok()) return route.fulfill(file);
        passwordList = file;
      }
      await route.fulfill(passwordList);
    });

    // Registered after the session stand-ins, so these run first; anything else falls back to them.
    await context.route('https://identitytoolkit.googleapis.com/**', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return this.reply(route, { status: 204, body: undefined });
      const url = request.url();
      const body = (request.postDataJSON() ?? {}) as { email?: string; password?: string; tenantId?: string; idToken?: string; requestType?: string };
      if (url.includes('accounts:signUp')) {
        const email = (body.email ?? '').toLowerCase();
        this.firebaseSignUps.push({ email, tenantId: body.tenantId });
        if (email === TAKEN_EMAIL) return this.reply(route, { status: 400, body: { error: { code: 400, message: 'EMAIL_EXISTS' } } });
        this.email = email;
        this.signUpTenant = body.tenantId;
        const uid = `uid-new-${this.firebaseSignUps.length}`;
        return this.reply(route, {
          status: 200,
          body: {
            kind: 'identitytoolkit#SignupNewUserResponse',
            localId: uid,
            email,
            idToken: idToken(uid, email, body.tenantId ?? ''),
            refreshToken: 'refresh-new',
            expiresIn: '3600',
          },
        });
      }
      if (url.includes('accounts:lookup') && claims(body.idToken ?? '').user_id?.startsWith('uid-new-')) {
        const { user_id, email } = claims(body.idToken ?? '');
        return this.reply(route, {
          status: 200,
          body: {
            kind: 'identitytoolkit#GetAccountInfoResponse',
            users: [
              {
                localId: user_id,
                email,
                emailVerified: false,
                providerUserInfo: [{ providerId: 'password', email, federatedId: email, rawId: email }],
                passwordUpdatedAt: Date.now(),
                validSince: String(Math.floor(Date.now() / 1000)),
                lastLoginAt: String(Date.now()),
                createdAt: String(Date.now()),
                tenantId: this.signUpTenant,
              },
            ],
          },
        });
      }
      if (url.includes('accounts:sendOobCode')) {
        this.oobRequests.push({ requestType: body.requestType ?? '', email: body.email });
        // Without email enumeration protection Firebase says when no account has the address.
        if (body.email === 'sample.busy@example.test') return this.reply(route, { status: 400, body: { error: { code: 400, message: 'TOO_MANY_ATTEMPTS_TRY_LATER' } } });
        if (body.email === 'sample.nobody@example.test') return this.reply(route, { status: 400, body: { error: { code: 400, message: 'EMAIL_NOT_FOUND' } } });
        return this.reply(route, { status: 200, body: { kind: 'identitytoolkit#GetOobConfirmationCodeResponse', email: body.email ?? this.email } });
      }
      if (url.includes('accounts:delete')) {
        this.deletedUsers++;
        return this.reply(route, { status: 200, body: { kind: 'identitytoolkit#DeleteAccountResponse' } });
      }
      return route.fallback();
    });

    await context.route(/\/api\/v1\/(auth\/sign-up|auth\/verify-phone(\/start)?|invitations\/[^/?]+(\/accept)?|reference\/locations|me(?:\/verification|\/documents)?)(\?.*)?$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return this.reply(route, { status: 204, body: undefined });
      const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, '');
      if (path === '/me' && !this.email) return route.fallback();
      this.calls.push(request);
      const key = `${request.method()} ${path}`;
      const queued = this.queued.get(key)?.shift();
      if (queued) return this.reply(route, queued);
      switch (key) {
        case 'GET /me':
          return this.reply(route, this.me());
        case 'POST /auth/sign-up':
          return this.reply(route, { status: 201, body: { account_id: '0192a1b2-c3d4-7e5f-8a6b-000000000901', account_state: 'otp_pending', otp_channel: 'whatsapp' } });
        case 'POST /auth/verify-phone/start':
          return this.reply(route, { status: 202, body: { channel: 'whatsapp', resend_after_seconds: 30, expires_in_seconds: 600 } });
        case 'POST /auth/verify-phone': {
          const { code } = (request.postDataJSON() ?? {}) as { code?: string };
          if (code !== CODE) return this.reply(route, error(401, 'OTP_INVALID'));
          this.verified = true;
          return this.reply(route, { status: 200, body: { account_state: 'active' } });
        }
        // The verification page a business sign-up lands on (T322): its draft grant, no documents yet.
        case 'GET /me/verification':
          return this.reply(route, {
            status: 200,
            body: {
              grants: this.grant
                ? [{ grant_id: '0192a1b2-c3d4-7e5f-8a6b-000000000902', ...this.grant, state: 'draft', submitted_documents: [], reason: null, next_step: 'submit_documents', reapply_after: null }]
                : [],
            },
          });
        case 'GET /me/documents':
          return this.reply(route, { status: 200, body: { items: [] } });
        case 'GET /reference/locations':
          return this.reply(route, { status: 200, body: LOCATIONS, headers: { etag: '"loc-1"' } });
        case `GET /invitations/${INVITE_TOKEN}`:
          return this.reply(route, {
            status: 200,
            body: { company_name: 'Sample Maintenance LLC', email_hint: 's***@example.test', service_categories: ['plumber', 'ac'], expires_at: '2026-12-08T08:00:00Z' },
            headers: { 'cache-control': 'no-store' },
          });
        case `POST /invitations/${INVITE_TOKEN}/accept`:
          this.grant = { role: 'provider', role_subtype: null };
          return this.reply(route, { status: 201, body: { account_id: '0192a1b2-c3d4-7e5f-8a6b-000000000901', account_state: 'otp_pending', otp_channel: 'whatsapp' } });
        default:
          return this.reply(route, error(404, 'NOT_FOUND'));
      }
    });
  }
}

export { error as apiErrorAnswer };
