// POST /documents with upload progress. fetch has no upload progress, so the request goes through XMLHttpRequest,
// under the session's API wrapper (headers, token refresh, session ends, timeout). No cookies are sent.
import { apiErrorFrom } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import type { DocumentMetadata, UploadTransport } from './upload-queue';

type FetchFor = (onProgress: (fraction: number) => void) => (request: Request) => Promise<Response>;

/** Five minutes per file (architecture 126.1). */
export const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

type Xhr = Pick<
  XMLHttpRequest,
  'open' | 'setRequestHeader' | 'send' | 'abort' | 'getAllResponseHeaders' | 'status' | 'responseText' | 'withCredentials' | 'onload' | 'onerror' | 'onabort' | 'ontimeout'
> & { upload: Pick<XMLHttpRequestUpload, 'onprogress'> };

function headersOf(raw: string): Headers {
  const headers = new Headers();
  for (const line of raw.trim().split(/[\r\n]+/)) {
    const at = line.indexOf(':');
    if (at > 0) {
      try {
        headers.append(line.slice(0, at).trim(), line.slice(at + 1).trim());
      } catch {
        // A header the browser would not expose anyway.
      }
    }
  }
  return headers;
}

/**
 * A fetch over XMLHttpRequest that reports the sent fraction. It rejects like fetch: a TypeError when the
 * connection fails, the signal's reason when aborted (the wrapper's timeout included).
 */
export function xhrFetch(onProgress: (fraction: number) => void, XhrClass: new () => Xhr = XMLHttpRequest): (request: Request) => Promise<Response> {
  return async (request) => {
    const body = request.body ? await request.arrayBuffer() : null;
    return new Promise<Response>((resolve, reject) => {
      const { signal } = request;
      if (signal.aborted) return reject(signal.reason);
      const xhr = new XhrClass();
      xhr.open(request.method, request.url);
      xhr.withCredentials = false;
      request.headers.forEach((value, name) => xhr.setRequestHeader(name, value));
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
      };
      const stop = () => xhr.abort();
      signal.addEventListener('abort', stop, { once: true });
      const settle = () => signal.removeEventListener('abort', stop);
      xhr.onload = () => {
        settle();
        const status = xhr.status;
        try {
          resolve(new Response(status === 204 ? null : xhr.responseText, { status, headers: headersOf(xhr.getAllResponseHeaders()) }));
        } catch {
          reject(new TypeError('Upload failed'));
        }
      };
      xhr.onerror = xhr.ontimeout = () => {
        settle();
        reject(new TypeError('Upload failed'));
      };
      xhr.onabort = () => {
        settle();
        reject(signal.aborted ? signal.reason : new DOMException('Aborted', 'AbortError'));
      };
      xhr.send(body);
    });
  };
}

/**
 * The transport of the upload queue: one multipart POST /documents per file, with its Idempotency-Key.
 * fetchFor gives the session's upload fetch for one request's progress (SessionStore.uploadFetch over xhrFetch).
 */
export function documentsTransport(baseUrl: string, fetchFor: FetchFor): UploadTransport {
  return async ({ grantId, docType, file, expiryDate, idempotencyKey, onProgress, signal }) => {
    const form = new FormData();
    // The user's file name is never sent: the API discards it, so it never leaves the browser.
    form.set('file', file, 'document');
    form.set('doc_type', docType);
    form.set('grant_id', grantId);
    if (expiryDate) form.set('expiry_date', expiryDate);
    return send<DocumentMetadata>(fetchFor(onProgress), new Request(`${baseUrl}/documents`, { method: 'POST', body: form, headers: { 'Idempotency-Key': idempotencyKey }, signal }));
  };
}

/**
 * The transport of a listing's documents (the listing form): one multipart POST /documents/listing per file, with its
 * Idempotency-Key. The document stays unlinked until the listing names it; the slot's grantId is not sent.
 */
export function listingDocumentsTransport(
  baseUrl: string,
  fetchFor: FetchFor,
): UploadTransport<components['schemas']['ListingDocumentMetadata'], components['schemas']['ListingDocType']> {
  return async ({ docType, file, idempotencyKey, onProgress, signal }) => {
    const form = new FormData();
    form.set('file', file, 'document');
    form.set('doc_type', docType);
    return send(fetchFor(onProgress), new Request(`${baseUrl}/documents/listing`, { method: 'POST', body: form, headers: { 'Idempotency-Key': idempotencyKey }, signal }));
  };
}

async function send<M>(fetch: (request: Request) => Promise<Response>, request: Request): Promise<M> {
  const response = await fetch(request);
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw apiErrorFrom(response.status, response.headers, body);
  return body as M;
}
