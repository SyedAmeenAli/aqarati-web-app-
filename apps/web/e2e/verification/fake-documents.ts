import type { BrowserContext, Request, Route } from '@playwright/test';
import { FakeBackend, me } from '../session/fake-backend';

// The documents and verification parts of the Aqarati API, on top of the session stand-ins
// (../session/fake-backend.ts). Synthetic data only: every file is a small made-up "AQARATI TEST DOCUMENT".

export const GRANT_ID = '0192a1b2-c3d4-7e5f-8a6b-000000000902';

type Answer = { status: number; body?: unknown; headers?: Record<string, string> };
/** A queued answer for POST /documents of one type: an answer, 'drop' (the connection fails) or 'hold' (no answer until released). */
type Upload = Answer | 'drop' | 'hold';

export type Doc = {
  id: string;
  grant_id: string;
  doc_type: string;
  state: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
  expiry_date: string | null;
  rejection_reason_code: string | null;
  replaces_document_id: string | null;
};

export type Grant = {
  grant_id: string;
  role: string;
  role_subtype: string | null;
  state: string;
  submitted_documents: { id: string; doc_type: string; state: string; uploaded_at: string | null; expiry_date: string | null }[];
  reason: { code: string; message: string } | null;
  next_step: string;
  reapply_after: string | null;
};

let ids = 0;
export function doc(doc_type: string, state: string, more: Partial<Doc> = {}): Doc {
  return {
    id: `0192a1b2-c3d4-7e5f-8a6b-${String(5000 + ++ids).padStart(12, '0')}`,
    grant_id: GRANT_ID,
    doc_type,
    state,
    content_type: 'application/pdf',
    size_bytes: 2048,
    uploaded_at: '2026-11-20T08:00:00Z',
    expiry_date: null,
    rejection_reason_code: null,
    replaces_document_id: null,
    ...more,
  };
}

/** A small file of each kind, marked as a test document. */
export const FILES = {
  pdf: (name = 'sample.pdf') => ({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% AQARATI TEST DOCUMENT\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'),
  }),
  png: (name = 'sample.png') => ({
    name,
    mimeType: 'image/png',
    buffer: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('AQARATI TEST DOCUMENT')]),
  }),
  jpeg: (name = 'sample.jpg') => ({
    name,
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('AQARATI TEST DOCUMENT')]),
  }),
  /** 12 MB: over the 10 MB limit. */
  tooBig: () => ({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(12 * 1024 * 1024, 0x20)]) }),
};

const error = (status: number, code: string, details: unknown[] = []): Answer => ({
  status,
  body: { error: { code, message: code, request_id: `req-${code.toLowerCase()}`, details } },
});

/** The multipart field of a request body, or undefined. */
function field(request: Request, name: string): string | undefined {
  const body = request.postDataBuffer()?.toString('latin1') ?? '';
  return new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)\\r\\n`).exec(body)?.[1];
}

export class DocumentsBackend extends FakeBackend {
  grant: Grant;
  documents: Doc[] = [];
  /** POST /documents, POST /me/verification/submit and /resubmit requests, in order. */
  readonly calls: Request[] = [];
  /** Queued answers of POST /documents per doc_type. */
  readonly uploads = new Map<string, Upload[]>();
  private held: (() => void)[] = [];

  constructor(webOrigin: string, grant: Partial<Grant> = {}) {
    super(webOrigin);
    this.grant = {
      grant_id: GRANT_ID,
      role: 'seller',
      role_subtype: 'agent',
      state: 'draft',
      submitted_documents: [],
      reason: null,
      next_step: 'submit_documents',
      reapply_after: null,
      ...grant,
    };
    const signedIn = me({ business: true, first: 'Sample', last: 'Agent' });
    this.meAnswers = [
      {
        status: 200,
        body: {
          ...signedIn,
          role_grants: [{ id: GRANT_ID, role: this.grant.role, role_subtype: this.grant.role_subtype, state: this.grant.state, rejection_reason: null, organization_id: null }],
          workspace: { kind: 'buyer', business_available: false },
        },
      },
    ];
  }

  queueUpload(docType: string, ...answers: Upload[]) {
    this.uploads.set(docType, [...(this.uploads.get(docType) ?? []), ...answers]);
  }

  /** Answers every held upload. */
  release() {
    for (const go of this.held.splice(0)) go();
  }

  heldCount() {
    return this.held.length;
  }

  uploadsOf(docType?: string) {
    return this.calls.filter((request) => request.url().endsWith('/documents') && (!docType || field(request, 'doc_type') === docType));
  }

  fieldOf(request: Request, name: string) {
    return field(request, name);
  }

  callsTo(path: string) {
    return this.calls.filter((request) => new URL(request.url()).pathname.endsWith(path));
  }

  private cors(request: Request) {
    return {
      'access-control-allow-origin': request.headers()['origin'] ?? '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, DELETE',
      'access-control-expose-headers': 'X-Request-ID, Retry-After',
      'content-type': 'application/json',
    };
  }

  private reply(route: Route, { status, body, headers }: Answer) {
    const request = route.request();
    return route.fulfill({ status, headers: { ...this.cors(request), ...headers }, body: body === undefined ? '' : JSON.stringify(body) });
  }

  private stored(request: Request): Answer {
    const type = field(request, 'doc_type') ?? '';
    const previous = this.documents.find((item) => item.doc_type === type);
    const stored = doc(type, 'uploaded', {
      uploaded_at: '2026-12-02T08:00:00Z',
      expiry_date: field(request, 'expiry_date') ?? null,
      replaces_document_id: previous && ['rejected', 'expired'].includes(previous.state) ? previous.id : null,
    });
    this.documents = [...this.documents.filter((item) => item.doc_type !== type), stored];
    return { status: 201, body: stored };
  }

  private sendForReview(): Answer {
    this.documents = this.documents.map((item) => (item.state === 'uploaded' ? { ...item, state: 'pending_review' } : item));
    this.grant = {
      ...this.grant,
      state: 'pending_verification',
      next_step: 'wait_for_review',
      reason: null,
      submitted_documents: this.documents.map(({ id, doc_type, state, uploaded_at, expiry_date }) => ({ id, doc_type, state, uploaded_at, expiry_date })),
    };
    return {
      status: 202,
      body: { id: GRANT_ID, role: this.grant.role, role_subtype: this.grant.role_subtype, state: 'pending_verification', rejection_reason: null, organization_id: null },
    };
  }

  override async install(context: BrowserContext) {
    await super.install(context);
    await context.route(/\/api\/v1\/(documents|me\/documents|me\/verification(\/submit|\/resubmit)?)(\?.*)?$/, async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: this.cors(request) });
      const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, '');
      const key = `${request.method()} ${path}`;
      if (request.method() === 'POST') this.calls.push(request);
      switch (key) {
        case 'GET /me/verification':
          return this.reply(route, { status: 200, body: { grants: [this.grant] }, headers: { 'cache-control': 'no-store' } });
        case 'GET /me/documents':
          return this.reply(route, { status: 200, body: { items: this.documents }, headers: { 'cache-control': 'no-store' } });
        case 'POST /documents': {
          const next = this.uploads.get(field(request, 'doc_type') ?? '')?.shift();
          if (next === 'drop') return route.abort('internetdisconnected');
          if (next === 'hold') {
            await new Promise<void>((resolve) => this.held.push(resolve));
            return this.reply(route, this.stored(request));
          }
          return this.reply(route, next ?? this.stored(request));
        }
        case 'POST /me/verification/submit':
        case 'POST /me/verification/resubmit':
          return this.reply(route, this.sendForReview());
        default:
          return this.reply(route, error(404, 'NOT_FOUND'));
      }
    });
  }
}

export { error as apiErrorAnswer };
