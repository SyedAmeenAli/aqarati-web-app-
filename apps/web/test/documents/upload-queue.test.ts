import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  MAX_DOCUMENT_BYTES,
  UploadQueue,
  checkFile,
  classifyUploadError,
  slotKey,
  type UploadRequest,
} from '../../src/features/documents/upload-queue';

const GRANT = '0192a1b2-c3d4-7e5f-8a6b-000000000902';
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];

const file = (head: number[], size = 1024) => {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return new Blob([bytes]);
};

/** A Blob-like file of any size that records whether its bytes were read. */
function bigFile(size: number) {
  const read = vi.fn();
  return {
    file: {
      size,
      type: 'application/pdf',
      slice: () => {
        read();
        return new Blob([new Uint8Array(PDF)]);
      },
    } as unknown as Blob,
    read,
  };
}

const metadata = (docType: string) => ({
  id: `doc-${docType}`,
  grant_id: GRANT,
  doc_type: docType,
  state: 'uploaded',
  content_type: 'application/pdf',
  size_bytes: 1024,
  uploaded_at: '2026-12-02T08:00:00Z',
  expiry_date: null,
  rejection_reason_code: null,
  replaces_document_id: null,
});

const responseError = (status: number, code: string, details: { field: string; code: string }[] = []) =>
  new ApiError('response', status, code as never, code, 'req-1', details as never);

/** A transport that runs a script per call; every request it was given is kept. */
function transport(...scripts: ((request: UploadRequest) => Promise<unknown>)[]) {
  const requests: UploadRequest[] = [];
  const send = vi.fn(async (request: UploadRequest) => {
    requests.push(request);
    const script = scripts.shift() ?? (async () => metadata(request.docType));
    return script(request) as never;
  });
  return { send, requests };
}

/** A transport that answers per document type, in order per type; every request it was given is kept. */
function byType(scripts: Record<string, ((request: UploadRequest) => Promise<unknown>)[]>) {
  const requests: UploadRequest[] = [];
  const send = vi.fn(async (request: UploadRequest) => {
    requests.push(request);
    const script = scripts[request.docType]?.shift() ?? (async () => metadata(request.docType));
    return script(request) as never;
  });
  return { send, requests };
}

let keys = 0;
const queueWith = (send: (request: UploadRequest) => Promise<never>) => {
  const changes = vi.fn();
  const queue = new UploadQueue({ transport: send, newKey: () => `key-${++keys}`, onChange: changes });
  return { queue, changes };
};

const photo = { grantId: GRANT, docType: 'photo_id' } as const;
const licence = { grantId: GRANT, docType: 'agent_licence' } as const;

describe('upload: file check before sending', () => {
  it('accepts PDF, JPEG and PNG by their first bytes', async () => {
    expect(await checkFile(file(PDF))).toBe('ok');
    expect(await checkFile(file(PNG))).toBe('ok');
    expect(await checkFile(file(JPEG))).toBe('ok');
  });

  it('refuses other content, whatever the name or declared type', async () => {
    expect(await checkFile(new Blob(['MZ not a document'], { type: 'application/pdf' }))).toBe('wrongType');
    expect(await checkFile(new Blob([]))).toBe('wrongType');
  });

  it('refuses a 12 MB file without reading it', async () => {
    const { file: twelve, read } = bigFile(12 * 1024 * 1024);
    expect(await checkFile(twelve)).toBe('tooLarge');
    expect(read).not.toHaveBeenCalled();
  });

  it('allows exactly 10 MB and refuses one byte more', async () => {
    expect(MAX_DOCUMENT_BYTES).toBe(10 * 1024 * 1024);
    expect(await checkFile(bigFile(MAX_DOCUMENT_BYTES).file)).toBe('ok');
    expect(await checkFile(bigFile(MAX_DOCUMENT_BYTES + 1).file)).toBe('tooLarge');
  });
});

describe('upload queue', () => {
  it('a 12 MB file is refused in the browser: nothing is sent', async () => {
    const { send } = transport();
    const { queue } = queueWith(send);
    await queue.choose(photo, bigFile(12 * 1024 * 1024).file);
    expect(queue.get(photo)).toEqual({ status: 'refused', error: 'tooLarge' });
    expect(send).not.toHaveBeenCalled();
  });

  it('a file of another type is refused: nothing is sent', async () => {
    const { send } = transport();
    const { queue } = queueWith(send);
    await queue.choose(photo, new Blob(['GIF89a']));
    expect(queue.get(photo)).toEqual({ status: 'refused', error: 'wrongType' });
    expect(send).not.toHaveBeenCalled();
  });

  it('an expiry-tracked type needs its date before anything is sent', async () => {
    const { send } = transport();
    const { queue } = queueWith(send);
    await queue.choose(licence, file(PDF), { expiryRequired: true });
    expect(queue.get(licence)).toEqual({ status: 'refused', error: 'expiryMissing' });
    expect(send).not.toHaveBeenCalled();
    await queue.choose(licence, file(PDF), { expiryRequired: true, expiryDate: '2027-06-30' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].expiryDate).toBe('2027-06-30');
  });

  it('shows progress, then processing while the API scans, then done with the metadata', async () => {
    const seen: unknown[] = [];
    let finish!: (value: unknown) => void;
    const { send } = transport(
      (request) =>
        new Promise((resolve) => {
          request.onProgress(0.25);
          seen.push(queueRef.get(photo));
          request.onProgress(1);
          seen.push(queueRef.get(photo));
          finish = resolve;
        }),
    );
    const { queue: queueRef } = queueWith(send);
    const done = queueRef.choose(photo, file(PDF));
    await vi.waitFor(() => expect(finish).toBeDefined());
    expect(seen).toEqual([
      { status: 'uploading', progress: 0.25, retrying: false },
      { status: 'processing' },
    ]);
    finish(metadata('photo_id'));
    await done;
    expect(queueRef.get(photo)).toEqual({ status: 'done', document: metadata('photo_id') });
  });

  it('sends one POST per file with the grant, the type and an Idempotency-Key', async () => {
    const { send, requests } = transport();
    const { queue } = queueWith(send);
    const chosen = file(PNG);
    await queue.choose(photo, chosen);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ grantId: GRANT, docType: 'photo_id', file: chosen });
    expect(requests[0]!.idempotencyKey).toMatch(/^key-\d+$/);
  });

  it('network drop at 60 %: only that file shows Retry; the other file is unaffected', async () => {
    const { send } = byType({
      photo_id: [
        async (request) => {
          request.onProgress(0.6);
          throw new ApiError('network', 0);
        },
      ],
    });
    const { queue } = queueWith(send);
    await Promise.all([queue.choose(photo, file(PDF)), queue.choose(licence, file(PDF), { expiryRequired: true, expiryDate: '2027-06-30' })]);
    expect(queue.get(photo)).toEqual({ status: 'failed', error: 'generic' });
    expect(queue.get(licence)).toEqual({ status: 'done', document: metadata('agent_licence') });
  });

  it('Retry sends the same file again with the same Idempotency-Key, and only that file', async () => {
    const { send, requests } = byType({
      photo_id: [
        async (request) => {
          request.onProgress(0.6);
          throw new ApiError('network', 0);
        },
        async (request) => {
          request.onProgress(0.5);
          expect(queueRef.get(photo)).toEqual({ status: 'uploading', progress: 0.5, retrying: true });
          return metadata('photo_id');
        },
      ],
    });
    const { queue: queueRef } = queueWith(send);
    const chosen = file(PDF);
    await Promise.all([queueRef.choose(photo, chosen), queueRef.choose(licence, file(PDF), { expiryRequired: true, expiryDate: '2027-06-30' })]);
    await queueRef.retry(photo);
    expect(requests).toHaveLength(3);
    const photos = requests.filter((request) => request.docType === 'photo_id');
    const licences = requests.filter((request) => request.docType === 'agent_licence');
    expect(photos).toHaveLength(2);
    expect(licences).toHaveLength(1);
    expect(photos[1]!.file).toBe(chosen);
    expect(photos[1]!.idempotencyKey).toBe(photos[0]!.idempotencyKey);
    expect(licences[0]!.idempotencyKey).not.toBe(photos[0]!.idempotencyKey);
    expect(queueRef.get(photo)).toEqual({ status: 'done', document: metadata('photo_id') });
  });

  it('a new file (or a new expiry date) is a new intent: a new Idempotency-Key', async () => {
    const { send, requests } = transport(
      async () => {
        throw new ApiError('network', 0);
      },
      async () => metadata('agent_licence'),
      async () => metadata('agent_licence'),
    );
    const { queue } = queueWith(send);
    await queue.choose(licence, file(PDF), { expiryRequired: true, expiryDate: '2027-06-30' });
    await queue.choose(licence, file(PDF), { expiryRequired: true, expiryDate: '2027-06-30' });
    await queue.choose(licence, file(PDF), { expiryRequired: true, expiryDate: '2027-07-31' });
    const used = requests.map((request) => request.idempotencyKey);
    expect(new Set(used).size).toBe(3);
  });

  it('a timeout after 5 minutes can be retried', async () => {
    const { send } = transport(async () => {
      throw new ApiError('timeout', 0);
    });
    const { queue } = queueWith(send);
    await queue.choose(photo, file(PDF));
    expect(queue.get(photo)).toEqual({ status: 'failed', error: 'generic' });
  });

  it('a file being sent cannot be sent twice at once', async () => {
    let finish!: (value: unknown) => void;
    const { send } = transport(() => new Promise((resolve) => (finish = resolve)));
    const { queue } = queueWith(send);
    const first = queue.choose(photo, file(PDF));
    await vi.waitFor(() => expect(finish).toBeDefined());
    await queue.choose(photo, file(PDF));
    await queue.retry(photo);
    expect(send).toHaveBeenCalledTimes(1);
    finish(metadata('photo_id'));
    await first;
  });

  it('cancelAll aborts what is being sent, forgets the files and shows nothing of its own', async () => {
    let signal!: AbortSignal;
    const { send } = transport(
      (request) =>
        new Promise((_, reject) => {
          signal = request.signal;
          request.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    const { queue } = queueWith(send);
    const sending = queue.choose(photo, file(PDF));
    await vi.waitFor(() => expect(signal).toBeDefined());
    queue.cancelAll();
    await sending;
    expect(signal.aborted).toBe(true);
    expect(queue.get(photo)).toEqual({ status: 'idle' });
    await queue.retry(photo);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a refused file is forgotten: Retry has nothing to send', async () => {
    const { send } = transport(async () => {
      throw responseError(422, 'FILE_INFECTED');
    });
    const { queue } = queueWith(send);
    await queue.choose(photo, file(PDF));
    expect(queue.get(photo)).toEqual({ status: 'refused', error: 'infected' });
    await queue.retry(photo);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('tells its owner about every change', async () => {
    const { send } = transport();
    const { queue, changes } = queueWith(send);
    await queue.choose(photo, file(PDF));
    expect(changes).toHaveBeenCalled();
    expect(slotKey(photo)).toBe(`${GRANT}:photo_id`);
  });
});

describe('upload errors (as the mobile app)', () => {
  it.each([
    [responseError(413, 'PAYLOAD_TOO_LARGE'), { error: 'tooLarge', retryable: false, endsSession: false }],
    [responseError(415, 'UNSUPPORTED_MEDIA_TYPE'), { error: 'wrongType', retryable: false, endsSession: false }],
    [responseError(422, 'FILE_INFECTED'), { error: 'infected', retryable: false, endsSession: false }],
    [responseError(503, 'DOCUMENT_STORAGE_UNAVAILABLE'), { error: 'paused', retryable: true, endsSession: false }],
    [responseError(503, 'DEPENDENCY_UNAVAILABLE'), { error: 'paused', retryable: true, endsSession: false }],
    [
      responseError(409, 'ILLEGAL_TRANSITION', [{ field: 'body.doc_type', code: 'DOCUMENT_NOT_REPLACEABLE' }]),
      { error: 'notReplaceable', retryable: false, endsSession: false },
    ],
    [responseError(409, 'IDEMPOTENCY_IN_PROGRESS'), { error: 'generic', retryable: true, endsSession: false }],
    [responseError(429, 'RATE_LIMITED'), { error: 'rateLimited', retryable: true, endsSession: false }],
    [responseError(500, 'INTERNAL'), { error: 'generic', retryable: true, endsSession: false }],
    [responseError(422, 'IDEMPOTENCY_KEY_REUSED'), { error: 'generic', retryable: false, endsSession: false }],
    [responseError(400, 'VALIDATION_FAILED'), { error: 'generic', retryable: false, endsSession: false }],
    [responseError(403, 'ACCOUNT_SUSPENDED'), { error: 'generic', retryable: false, endsSession: true }],
    [responseError(401, 'SESSION_REVOKED'), { error: 'generic', retryable: false, endsSession: true }],
    [new ApiError('network', 0), { error: 'generic', retryable: true, endsSession: false }],
    [new ApiError('timeout', 0), { error: 'generic', retryable: true, endsSession: false }],
    [new Error('unexpected'), { error: 'generic', retryable: true, endsSession: false }],
  ])('%s', (error, expected) => {
    expect(classifyUploadError(error)).toEqual(expected);
  });

  it('a session-ending answer resets the file without a message of its own', async () => {
    const { send } = transport(async () => {
      throw responseError(403, 'ACCOUNT_SUSPENDED');
    });
    const { queue } = queueWith(send);
    await queue.choose(photo, file(PDF));
    expect(queue.get(photo)).toEqual({ status: 'idle' });
  });
});

describe('cancelAll while a chosen file is still being checked', () => {
  it('lets the file go: it is never sent', async () => {
    const { send } = transport();
    const queue = new UploadQueue({ transport: send as never });
    const slot = { grantId: GRANT, docType: 'title_deed' } as never;
    const choosing = queue.choose(slot, file(PDF));
    queue.cancelAll();
    await choosing;
    expect(send).not.toHaveBeenCalled();
    expect(queue.get(slot).status).toBe('idle');
  });
});
