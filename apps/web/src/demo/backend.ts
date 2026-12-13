// DEMO BACKEND ONLY (DEMO_BACKEND=1): the stand-in Firebase Authentication and Aqarati API of a demo deployment. It
// reuses the end-to-end stand-ins through ./shim.ts. Three demo accounts sign in; any other email can go through the
// sign-up flow. Synthetic data only; the passwords exist nowhere but here.
import { AccountBackend } from '../../e2e/account/fake-account';
import { BookingsBackend } from '../../e2e/bookings/fake-bookings';
import { OnboardingBackend } from '../../e2e/onboarding/fake-onboarding';
import { BusinessBackend } from '../../e2e/workspace/fake-business';
import { ListingFormBackend } from '../../e2e/workspace/fake-listing-form';
import { DocumentsBackend } from '../../e2e/verification/fake-documents';
import { ShimContext, toResponse, toShimRequest, type Fulfilled } from './shim';

export const DEMO_PASSWORD = 'Demo-Aqarati-2026';
export const DEMO_USERS = {
  customer: { email: 'demo.customer@example.test', label: 'Customer (buyer, renter)' },
  broker: { email: 'demo.broker@example.test', label: 'Broker (listings workspace)' },
  developer: { email: 'demo.developer@example.test', label: 'Developer (company profile, projects)' },
  provider: { email: 'demo.provider@example.test', label: 'Maintenance provider (company, bookings)' },
} as const;
type Persona = keyof typeof DEMO_USERS;

const ORIGIN = 'https://demo.local';
const RENDERER = process.env.DEMO_RENDERER_URL ?? 'http://127.0.0.1:3199';
const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
let serial = 0;
const TENANT = () => process.env.FIREBASE_CUSTOMER_TENANT_ID ?? 'customer-e2e';

function idToken(persona: Persona, tenant: string) {
  const now = Math.floor(Date.now() / 1000);
  const email = DEMO_USERS[persona].email;
  const claims = {
    iss: 'https://securetoken.google.com/aqarati-e2e',
    aud: 'aqarati-e2e',
    auth_time: now,
    user_id: `uid-demo-${persona}`,
    sub: `uid-demo-${persona}`,
    iat: now,
    exp: now + 3600,
    email,
    email_verified: true,
    persona,
    firebase: { identities: { email: [email] }, sign_in_provider: 'password', tenant },
    serial: ++serial,
  };
  return `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64(claims)}.demo`;
}

const personaOfToken = (token: string | undefined): Persona | null => {
  const part = /^(?:Bearer )?[^.]+\.([^.]+)\./.exec(token ?? '')?.[1];
  if (!part) return null;
  try {
    const claim = (JSON.parse(Buffer.from(part, 'base64url').toString()) as { persona?: string }).persona;
    return claim && claim in DEMO_USERS ? (claim as Persona) : null;
  } catch {
    return null;
  }
};

interface Group {
  main: ShimContext;
  extra: { match: RegExp; context: ShimContext }[];
}
const json = (status: number, body: unknown): Fulfilled => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function build() {
  const make = async (install: (context: ShimContext) => Promise<void>) => {
    const context = new ShimContext();
    await install(context);
    return context;
  };
  const asContext = (backend: { install(context: never): Promise<void> }) => (context: ShimContext) => backend.install(context as never);

  const BOOKINGS = /\/api\/v1\/(maintenance\/(categories|bookings)|me\/(bookings|engagements|reviews)|professionals\/[0-9a-f-]{36}\/engagements|engagements\/|reviews)/;
  const DOCS = /\/api\/v1\/(documents|me\/documents|me\/verification)/;
  const groups: Record<Persona, Group> = {
    customer: {
      main: await make(asContext(new AccountBackend(ORIGIN))),
      extra: [
        { match: BOOKINGS, context: await make(asContext(new BookingsBackend(ORIGIN))) },
        { match: DOCS, context: await make(asContext(new DocumentsBackend(ORIGIN))) },
      ],
    },
    broker: {
      main: await make(asContext(new ListingFormBackend(ORIGIN))),
      extra: [{ match: DOCS, context: await make(asContext(new DocumentsBackend(ORIGIN, { state: 'approved' }))) }],
    },
    developer: {
      main: await make(asContext(new BusinessBackend(ORIGIN, 'development'))),
      extra: [{ match: DOCS, context: await make(asContext(new DocumentsBackend(ORIGIN, { state: 'approved' }))) }],
    },
    provider: {
      main: await make(asContext(new BusinessBackend(ORIGIN, 'provider'))),
      extra: [{ match: DOCS, context: await make(asContext(new DocumentsBackend(ORIGIN, { state: 'approved' }))) }],
    },
  };
  const onboarding = await make(asContext(new OnboardingBackend(ORIGIN)));
  return { groups, onboarding };
}

let state: ReturnType<typeof build> | null = null;
const backends = () => (state ??= build());

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE', 'access-control-expose-headers': 'X-Request-ID, Retry-After' };

async function toRenderer(request: Request, path: string, search: string) {
  const headers = new Headers();
  const language = request.headers.get('accept-language');
  if (language) headers.set('accept-language', language);
  headers.set('authorization', 'Bearer renderer-local');
  try {
    const answer = await fetch(`${RENDERER}/api/v1${path}${search}`, { method: request.method, headers });
    return new Response(answer.body, { status: answer.status, headers: { 'content-type': answer.headers.get('content-type') ?? 'application/json', ...CORS } });
  } catch {
    return toResponse(json(503, { error: { code: 'UNAVAILABLE', message: 'demo data is starting', request_id: 'demo', details: [] } }));
  }
}

/** GET/POST/... /api/v1/<path>: the browser's calls to the Aqarati API. */
export async function demoApi(request: Request, path: string): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const url = new URL(request.url);
  const persona = personaOfToken(request.headers.get('authorization') ?? undefined);
  const { groups, onboarding } = await backends();
  const shim = await toShimRequest(request, `${ORIGIN}/api/v1${path}${url.search}`);
  if (persona) {
    const group = groups[persona];
    const extra = group.extra.find((entry) => entry.match.test(shim.url()));
    const done = (await (extra ?? { context: group.main }).context.dispatch(shim)) ?? (await group.main.dispatch(shim));
    return withCors(toResponse(done));
  }
  // Signed out: the public data the pages also read on the server.
  const authorization = request.headers.get('authorization');
  if (!authorization && request.method === 'GET' && /^\/(properties|professionals|maintenance|reference|public)/.test(path)) return toRenderer(request, path, url.search);
  if (!authorization && request.method === 'GET' && path === '/app/config') return withCors(toResponse(await onboarding.dispatch(shim)));
  return withCors(toResponse(await onboarding.dispatch(shim)));
}

function withCors(response: Response) {
  for (const [key, value] of Object.entries(CORS)) if (!response.headers.has(key)) response.headers.set(key, value);
  return response;
}

const firebaseError = (message: string) => json(400, { error: { code: 400, message } });

/** The Firebase Authentication endpoints the SDK calls (in emulator mode: at this site's own origin). */
export async function demoFirebase(request: Request, host: 'identitytoolkit' | 'securetoken', path: string): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const url = new URL(request.url);
  const href = `https://${host}.googleapis.com${path}${url.search}`;
  const shim = await toShimRequest(request, href);
  const { onboarding } = await backends();
  const body = (shim.postDataJSON() ?? {}) as Record<string, string>;
  if (process.env.DEMO_DEBUG) console.log('DEMOFB', host, path, JSON.stringify(body).slice(0, 300));
  const byEmail = (email: string | undefined) => (Object.entries(DEMO_USERS).find(([, user]) => user.email === (email ?? '').toLowerCase())?.[0] ?? null) as Persona | null;

  if (host === 'identitytoolkit') {
    if (path.includes('accounts:signInWithPassword')) {
      const persona = byEmail(body.email);
      if (persona) {
        if (body.password !== DEMO_PASSWORD) return withCors(toResponse(firebaseError('INVALID_PASSWORD')));
        const user = DEMO_USERS[persona];
        return withCors(toResponse(json(200, { kind: 'identitytoolkit#VerifyPasswordResponse', localId: `uid-demo-${persona}`, email: user.email, displayName: '', idToken: idToken(persona, body.tenantId || TENANT()), registered: true, refreshToken: `refresh-demo-${persona}`, expiresIn: '3600' })));
      }
    }
    if (path.includes('accounts:lookup')) {
      const persona = personaOfToken(body.idToken);
      if (persona) {
        const user = DEMO_USERS[persona];
        return withCors(toResponse(json(200, { kind: 'identitytoolkit#GetAccountInfoResponse', users: [{ localId: `uid-demo-${persona}`, email: user.email, emailVerified: true, providerUserInfo: [{ providerId: 'password', email: user.email, federatedId: user.email, rawId: user.email }], passwordUpdatedAt: 1762000000000, validSince: '1762000000', lastLoginAt: String(Date.now()), createdAt: '1762000000000', tenantId: TENANT() }] })));
      }
    }
  } else {
    const refresh = body.refresh_token ?? '';
    const persona = /^refresh-demo-(customer|broker|developer|provider)$/.exec(refresh)?.[1] as Persona | undefined;
    if (persona) {
      const token = idToken(persona, TENANT());
      return withCors(toResponse(json(200, { access_token: token, expires_in: '3600', token_type: 'Bearer', refresh_token: refresh, id_token: token, user_id: `uid-demo-${persona}`, project_id: 'aqarati-e2e' })));
    }
  }
  return withCors(toResponse(await onboarding.dispatch(shim)));
}
