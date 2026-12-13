import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { documentsTransport, listingDocumentsTransport, xhrFetch } from '../../src/features/documents/upload-transport';

const BASE = 'https://api.example.test/api/v1';

/** XMLHttpRequest stand-in: records what it was sent; the test drives its events. */
class FakeXhr {
  static last: FakeXhr | undefined;
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  responseText = '';
  responseHeaders = '';
  withCredentials = false;
  aborted = false;
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name.toLowerCase()] = value;
  }
  getAllResponseHeaders() {
    return this.responseHeaders;
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
}

const sent = () => vi.waitFor(() => expect(FakeXhr.last?.body).toBeDefined());

describe('xhrFetch: the upload request with progress', () => {
  it('sends the method, URL, headers and body, reports progress and returns the answer', async () => {
    FakeXhr.last = undefined;
    const progress: number[] = [];
    const fetch = xhrFetch((fraction) => progress.push(fraction), FakeXhr as never);
    const answer = fetch(
      new Request(`${BASE}/documents`, { method: 'POST', body: 'payload', headers: { 'Idempotency-Key': 'k1', Authorization: 'Bearer t' } }),
    );
    await sent();
    const xhr = FakeXhr.last!;
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe(`${BASE}/documents`);
    expect(xhr.headers['idempotency-key']).toBe('k1');
    expect(xhr.headers['authorization']).toBe('Bearer t');
    expect(xhr.withCredentials).toBe(false);
    expect(new TextDecoder().decode(xhr.body as ArrayBuffer)).toBe('payload');
    xhr.upload.onprogress!({ lengthComputable: true, loaded: 60, total: 100 });
    xhr.upload.onprogress!({ lengthComputable: false, loaded: 1, total: 0 });
    xhr.status = 201;
    xhr.responseText = '{"id":"d1"}';
    xhr.responseHeaders = 'content-type: application/json\r\nx-request-id: r1\r\n';
    xhr.onload!();
    const response = await answer;
    expect(progress).toEqual([0.6]);
    expect(response.status).toBe(201);
    expect(response.headers.get('x-request-id')).toBe('r1');
    expect(await response.json()).toEqual({ id: 'd1' });
  });

  it('a dropped connection rejects like fetch (TypeError)', async () => {
    FakeXhr.last = undefined;
    const answer = xhrFetch(() => {}, FakeXhr as never)(new Request(`${BASE}/documents`, { method: 'POST', body: 'x' }));
    await sent();
    FakeXhr.last!.onerror!();
    await expect(answer).rejects.toBeInstanceOf(TypeError);
  });

  it('the request signal aborts the upload with its reason', async () => {
    FakeXhr.last = undefined;
    const controller = new AbortController();
    const answer = xhrFetch(() => {}, FakeXhr as never)(new Request(`${BASE}/documents`, { method: 'POST', body: 'x', signal: controller.signal }));
    await sent();
    controller.abort(new DOMException('slow', 'TimeoutError'));
    await expect(answer).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(FakeXhr.last!.aborted).toBe(true);
  });
});

describe('documentsTransport: POST /documents', () => {
  const file = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], { type: 'application/pdf' });
  const metadata = { id: 'd1', grant_id: 'g1', doc_type: 'agent_licence', state: 'uploaded' };

  it('sends one multipart request: file, doc_type, grant_id, expiry_date, with the Idempotency-Key, and returns the metadata', async () => {
    const seen: Request[] = [];
    const progress = vi.fn();
    const transport = documentsTransport(BASE, (onProgress) => async (request) => {
      seen.push(request);
      onProgress(0.5);
      return new Response(JSON.stringify(metadata), { status: 201, headers: { 'Content-Type': 'application/json' } });
    });
    const result = await transport({
      grantId: 'g1',
      docType: 'agent_licence',
      file,
      expiryDate: '2027-06-30',
      idempotencyKey: 'key-1',
      onProgress: progress,
      signal: new AbortController().signal,
    });
    expect(result).toEqual(metadata);
    expect(progress).toHaveBeenCalledWith(0.5);
    const request = seen[0]!;
    expect(request.method).toBe('POST');
    expect(request.url).toBe(`${BASE}/documents`);
    expect(request.headers.get('idempotency-key')).toBe('key-1');
    const form = await request.formData();
    expect(form.get('doc_type')).toBe('agent_licence');
    expect(form.get('grant_id')).toBe('g1');
    expect(form.get('expiry_date')).toBe('2027-06-30');
    const part = form.get('file') as File;
    expect(part.size).toBe(5);
    // The user's file name is never sent.
    expect(part.name).toBe('document');
  });

  it('has no expiry_date when none is given', async () => {
    const seen: Request[] = [];
    const transport = documentsTransport(BASE, () => async (request) => {
      seen.push(request);
      return new Response(JSON.stringify(metadata), { status: 201 });
    });
    await transport({ grantId: 'g1', docType: 'photo_id', file, idempotencyKey: 'k', onProgress: () => {}, signal: new AbortController().signal });
    expect((await seen[0]!.formData()).has('expiry_date')).toBe(false);
  });

  it('throws the typed error of an error answer', async () => {
    const transport = documentsTransport(BASE, () => async () =>
      new Response(JSON.stringify({ error: { code: 'FILE_INFECTED', message: 'm', request_id: 'r', details: [] } }), { status: 422 }),
    );
    const sending = transport({ grantId: 'g1', docType: 'photo_id', file, idempotencyKey: 'k', onProgress: () => {}, signal: new AbortController().signal });
    await expect(sending).rejects.toBeInstanceOf(ApiError);
    await expect(sending).rejects.toMatchObject({ status: 422, code: 'FILE_INFECTED' });
  });
});

describe('listingDocumentsTransport: POST /documents/listing', () => {
  const file = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], { type: 'application/pdf' });
  const metadata = { id: 'd2', doc_type: 'title_deed', state: 'uploaded', property_id: null };

  it('sends the file and doc_type only (no grant, no file name), with the Idempotency-Key', async () => {
    const seen: Request[] = [];
    const transport = listingDocumentsTransport(BASE, () => async (request) => {
      seen.push(request);
      return new Response(JSON.stringify(metadata), { status: 201 });
    });
    const result = await transport({ grantId: 'listing', docType: 'title_deed', file, idempotencyKey: 'key-2', onProgress: () => {}, signal: new AbortController().signal });
    expect(result).toEqual(metadata);
    const request = seen[0]!;
    expect(request.url).toBe(`${BASE}/documents/listing`);
    expect(request.headers.get('idempotency-key')).toBe('key-2');
    const form = await request.formData();
    expect([...form.keys()].sort()).toEqual(['doc_type', 'file']);
    expect(form.get('doc_type')).toBe('title_deed');
    expect((form.get('file') as File).name).toBe('document');
  });

  it('throws the typed error of an error answer', async () => {
    const transport = listingDocumentsTransport(BASE, () => async () =>
      new Response(JSON.stringify({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'm', request_id: 'r', details: [] } }), { status: 415 }),
    );
    await expect(transport({ grantId: 'listing', docType: 'photo_id', file, idempotencyKey: 'k', onProgress: () => {}, signal: new AbortController().signal })).rejects.toMatchObject({ status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
  });
});
