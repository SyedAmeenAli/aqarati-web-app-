// DEMO BACKEND ONLY (DEMO_BACKEND=1). The stand-in services of the end-to-end tests (e2e/*/fake-*.ts) were written
// for Playwright's request interception. This small adapter lets the very same classes answer real HTTP requests of a
// demo deployment, so the demo needs no real Firebase project and no real API. Synthetic data only.

type Handler = (route: ShimRoute) => Promise<unknown> | unknown;

export class ShimRequest {
  constructor(
    private readonly href: string,
    private readonly verb: string,
    private readonly head: Record<string, string>,
    private readonly body: Buffer | null,
  ) {}
  url() {
    return this.href;
  }
  method() {
    return this.verb;
  }
  headers() {
    return this.head;
  }
  postData() {
    return this.body ? this.body.toString('utf8') : null;
  }
  postDataBuffer() {
    return this.body;
  }
  postDataJSON() {
    const text = this.postData();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return Object.fromEntries(new URLSearchParams(text));
    }
  }
}

export interface Fulfilled {
  status: number;
  headers: Record<string, string>;
  body: string | Buffer;
}

export class ShimRoute {
  fulfilled: Fulfilled | null = null;
  fellBack = false;
  constructor(private readonly req: ShimRequest) {}
  request() {
    return this.req;
  }
  async fulfill(init: { status?: number; headers?: Record<string, string>; body?: string | Buffer; contentType?: string; json?: unknown }) {
    const headers = { ...(init.headers ?? {}) };
    if (init.contentType) headers['content-type'] = init.contentType;
    const body = init.json !== undefined ? JSON.stringify(init.json) : (init.body ?? '');
    this.fulfilled = { status: init.status ?? 200, headers, body };
  }
  async abort() {
    this.fulfilled = { status: 503, headers: { 'content-type': 'application/json' }, body: '{"error":{"code":"UNAVAILABLE","message":"unavailable","request_id":"demo","details":[]}}' };
  }
  async fallback() {
    this.fellBack = true;
  }
  async fetch(): Promise<never> {
    throw new Error('not available in the demo backend');
  }
}

function matcherOf(pattern: string | RegExp): RegExp {
  if (pattern instanceof RegExp) return pattern;
  const source = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*');
  return new RegExp(`^${source}$`);
}

/** Stands in for Playwright's BrowserContext: records routes; the last added is tried first. */
export class ShimContext {
  private readonly routes: { match: RegExp; handler: Handler }[] = [];
  async route(pattern: string | RegExp, handler: Handler) {
    this.routes.push({ match: matcherOf(pattern), handler });
  }
  /** Whether some route (other than the catch-alls) would take this URL. */
  async dispatch(request: ShimRequest): Promise<Fulfilled | null> {
    for (let index = this.routes.length - 1; index >= 0; index--) {
      const entry = this.routes[index]!;
      if (!entry.match.test(request.url())) continue;
      const route = new ShimRoute(request);
      await entry.handler(route);
      if (route.fellBack) continue;
      if (route.fulfilled) return route.fulfilled;
    }
    return null;
  }
}

export async function toShimRequest(request: Request, href: string): Promise<ShimRequest> {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const buffer = hasBody ? Buffer.from(await request.arrayBuffer()) : null;
  return new ShimRequest(href, request.method, headers, buffer && buffer.length > 0 ? buffer : null);
}

export function toResponse(done: Fulfilled | null): Response {
  if (!done) {
    return new Response('{"error":{"code":"NOT_FOUND","message":"not found","request_id":"demo","details":[]}}', { status: 404, headers: { 'content-type': 'application/json' } });
  }
  const empty = done.status === 204 || done.status === 304;
  return new Response(empty ? null : new Uint8Array(typeof done.body === 'string' ? Buffer.from(done.body) : done.body), { status: done.status, headers: done.headers });
}
