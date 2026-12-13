// The upload of each document slot (a type of a grant), as the mobile app's DocumentUploadController: each slot
// sends, fails and retries on its own. The chosen file stays in this object's memory only (never in browser storage,
// state shown to React, logs or telemetry) and is let go after success, when refused, and on cancelAll.
import { newIdempotencyKey } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import type { ApplicantDocType } from './labels';

export type DocumentMetadata = components['schemas']['DocumentMetadata'];

/** The API's limit for one document: 10 MB. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export type UploadError = 'tooLarge' | 'wrongType' | 'infected' | 'paused' | 'notReplaceable' | 'rateLimited' | 'expiryMissing' | 'generic';

/** failed: Retry sends the same file again; refused: another file is needed. */
export type UploadItem<M = DocumentMetadata> =
  | { status: 'idle' }
  | { status: 'uploading'; progress: number; retrying: boolean }
  | { status: 'processing' }
  | { status: 'done'; document: M }
  | { status: 'failed'; error: UploadError }
  | { status: 'refused'; error: UploadError };

/** A document type of a grant; the listing form uses its own types (ListingDocType) under one form-wide key. */
export interface Slot<T extends string = ApplicantDocType> {
  grantId: string;
  docType: T;
}

export interface UploadRequest<T extends string = ApplicantDocType> extends Slot<T> {
  file: Blob;
  /** YYYY-MM-DD, for expiry-tracked types. */
  expiryDate?: string;
  idempotencyKey: string;
  /** The sent fraction, 0 to 1. */
  onProgress(fraction: number): void;
  signal: AbortSignal;
}

export type UploadTransport<M = DocumentMetadata, T extends string = ApplicantDocType> = (request: UploadRequest<T>) => Promise<M>;

export const slotKey = ({ grantId, docType }: Slot<string>) => `${grantId}:${docType}`;

/** %PDF-, FF D8 FF and the PNG signature: the type by the first bytes, never by the name or the declared type. */
const SIGNATURES = [
  [0x25, 0x50, 0x44, 0x46, 0x2d],
  [0xff, 0xd8, 0xff],
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
];

/** The browser's check before sending, for usability only (the API decides): the size first, without reading the file. */
export async function checkFile(file: Blob): Promise<'ok' | 'tooLarge' | 'wrongType'> {
  if (file.size > MAX_DOCUMENT_BYTES) return 'tooLarge';
  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  } catch {
    return 'wrongType';
  }
  return SIGNATURES.some((signature) => signature.length <= head.length && signature.every((byte, index) => head[index] === byte)) ? 'ok' : 'wrongType';
}

const SESSION_ENDS = new Set(['ACCOUNT_SUSPENDED', 'SESSION_REVOKED', 'UNAUTHENTICATED', 'TOKEN_EXPIRED']);

/** What to tell the user, whether the same file may be sent again, and whether the session handles it instead. */
export function classifyUploadError(error: unknown): { error: UploadError; retryable: boolean; endsSession: boolean } {
  const result = (kind: UploadError, retryable: boolean, endsSession = false) => ({ error: kind, retryable, endsSession });
  if (!(error instanceof ApiError)) return result('generic', true);
  if (error.kind !== 'response') return result('generic', true);
  if (error.code && SESSION_ENDS.has(error.code)) return result('generic', false, true);
  switch (error.code) {
    case 'PAYLOAD_TOO_LARGE':
      return result('tooLarge', false);
    case 'UNSUPPORTED_MEDIA_TYPE':
      return result('wrongType', false);
    case 'FILE_INFECTED':
      return result('infected', false);
    case 'DOCUMENT_STORAGE_UNAVAILABLE':
    case 'DEPENDENCY_UNAVAILABLE':
      return result('paused', true);
    case 'RATE_LIMITED':
      return result('rateLimited', true);
    case 'IDEMPOTENCY_IN_PROGRESS':
      return result('generic', true);
    case 'ILLEGAL_TRANSITION':
      if (error.details.some((detail) => detail.code === 'DOCUMENT_NOT_REPLACEABLE')) return result('notReplaceable', false);
  }
  return result('generic', error.status >= 500 || error.status === 429);
}

interface Entry<M> {
  item: UploadItem<M>;
  /** Held only between choosing and success or refusal: memory only. */
  file?: Blob;
  expiryDate?: string;
  /** One key per intent (this file with this expiry date), reused by Retry. */
  key?: string;
  abort?: AbortController;
}

const IDLE = { status: 'idle' } as const;

export class UploadQueue<M = DocumentMetadata, T extends string = ApplicantDocType> {
  private readonly entries = new Map<string, Entry<M>>();
  /** Counts cancelAll(): a file still being checked then is let go too. */
  private cancelled = 0;
  private readonly transport: UploadTransport<M, T>;
  private readonly newKey: () => string;
  private readonly onChange: () => void;

  constructor({ transport, newKey = newIdempotencyKey, onChange = () => {} }: { transport: UploadTransport<M, T>; newKey?: () => string; onChange?: () => void }) {
    this.transport = transport;
    this.newKey = newKey;
    this.onChange = onChange;
  }

  get(slot: Slot<T>): UploadItem<M> {
    return this.entries.get(slotKey(slot))?.item ?? IDLE;
  }

  /** Whether any file is being sent. */
  busy(): boolean {
    return [...this.entries.values()].some(({ item }) => item.status === 'uploading' || item.status === 'processing');
  }

  /** A file was chosen (picker or drop): checked here, then sent with a new Idempotency-Key. */
  async choose(slot: Slot<T>, file: Blob, { expiryRequired = false, expiryDate }: { expiryRequired?: boolean; expiryDate?: string } = {}): Promise<void> {
    const key = slotKey(slot);
    if (this.isSending(key)) return;
    if (expiryRequired && !expiryDate) return this.set(key, { item: { status: 'refused', error: 'expiryMissing' } });
    const { cancelled } = this;
    const check = await checkFile(file);
    if (this.cancelled !== cancelled || this.isSending(key)) return;
    if (check !== 'ok') return this.set(key, { item: { status: 'refused', error: check } });
    const entry: Entry<M> = { item: IDLE, file, expiryDate: expiryRequired ? expiryDate : undefined, key: this.newKey() };
    this.entries.set(key, entry);
    await this.send(slot, entry, false);
  }

  /** Sends the same file again with the same key; nothing when no file is held. */
  async retry(slot: Slot<T>): Promise<void> {
    const entry = this.entries.get(slotKey(slot));
    if (!entry?.file || entry.item.status !== 'failed') return;
    await this.send(slot, entry, true);
  }

  /** The page closes or the session ends: every upload stops and every file is let go, without a message. */
  cancelAll(): void {
    this.cancelled++;
    for (const entry of this.entries.values()) entry.abort?.abort();
    this.entries.clear();
    this.onChange();
  }

  private isSending(key: string) {
    const status = this.entries.get(key)?.item.status;
    return status === 'uploading' || status === 'processing';
  }

  private async send(slot: Slot<T>, entry: Entry<M>, retrying: boolean): Promise<void> {
    const key = slotKey(slot);
    const abort = (entry.abort = new AbortController());
    const live = () => this.entries.get(key) === entry && !abort.signal.aborted;
    this.update(entry, { status: 'uploading', progress: 0, retrying });
    try {
      const document = await this.transport({
        ...slot,
        file: entry.file!,
        expiryDate: entry.expiryDate,
        idempotencyKey: entry.key!,
        signal: abort.signal,
        onProgress: (fraction) => {
          if (!live()) return;
          const progress = Math.min(1, Math.max(0, fraction));
          this.update(entry, progress >= 1 ? { status: 'processing' } : { status: 'uploading', progress, retrying });
        },
      });
      if (!live()) return;
      this.set(key, { item: { status: 'done', document } });
    } catch (error) {
      if (!live()) return;
      const { error: kind, retryable, endsSession } = classifyUploadError(error);
      if (endsSession) return this.set(key, { item: IDLE });
      if (retryable) this.update(entry, { status: 'failed', error: kind });
      else this.set(key, { item: { status: 'refused', error: kind } });
    }
  }

  /** Replaces a slot's entry: any file it held is let go. */
  private set(key: string, entry: Entry<M>) {
    this.entries.set(key, entry);
    this.onChange();
  }

  private update(entry: Entry<M>, item: UploadItem<M>) {
    entry.item = item;
    this.onChange();
  }
}
