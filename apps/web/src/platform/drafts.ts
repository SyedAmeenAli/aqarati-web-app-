// Form drafts (architecture 128.3, W4): IndexedDB in the browser, field values only, 7 days, deleted on sign-out.
// Never a password, a file, a document or an ID, passport, resident card, registration, licence or deed number:
// the store itself refuses those field names, whatever form asks.

/** The IndexedDB database of the drafts; the session deletes it on sign-out (src/state/session-cleanup.ts). */
export const DRAFTS_DATABASE = 'aqarati-drafts';
/** Drafts older than this are deleted when the store opens, and never read back. */
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * The owner of drafts filled before sign-in (sign-up): there is no Firebase user yet. A browser can be shared, so
 * guest drafts last a day, never hold contact details and are deleted at any sign-in or sign-up.
 */
export const GUEST = 'guest';
export const GUEST_TTL_MS = 24 * 60 * 60 * 1000;
/** Never in a guest draft: how to reach the person. */
const GUEST_DENIED = /(^|_)(e_?mail|phone|mobile|tel|telephone|whatsapp|contact)($|_)/;
/** A wait that never holds sign-out up for long. */
const CLEANUP_LIMIT_MS = 2000;
const STORE = 'drafts';
const MAX_TEXT = 5000;

export type DraftValue = string | number | boolean;
export type DraftValues = Record<string, DraftValue>;
export interface DraftRecord {
  /** `<firebase uid>:<form id>` */
  key: string;
  values: DraftValues;
  /** Epoch milliseconds. */
  saved_at: number;
}

/** Where the records live: IndexedDB in the browser, memory in tests. */
export interface DraftBackend {
  all(): Promise<DraftRecord[]>;
  get(key: string): Promise<DraftRecord | undefined>;
  put(record: DraftRecord): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

// Field names in snake case (see normalName): secrets, codes, identity, registration and licence numbers, files.
// Whole name parts only, so "nationality", "profile_name" or "residential_area" stay allowed.
const DENIED = [
  /(^|_)(pass|password|passcode|passphrase|pwd|retype|secret|token|otp|cvv|pin)($|_)|(^|_)code$/,
  /(^|_)(national|civil|nid|passport|resident|residence|deed|iban|card)($|_)|(^|_)id_?(number|no)($|_)|number$|(^|_)no$/,
  /(^|_)(registration|licence|license|cr)($|_)/,
  /(^|_)(files?|documents?|attachments?|uploads?|blobs?|images?|photos?|scans?)($|_)/,
];

/** snake_case: acronyms and camelCase split, any other character a separator ("CRNumber", "cr-number": "cr_number"). */
function normalName(name: string): string {
  return name
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Whether a field name may never be stored in a draft. */
export function isDeniedField(name: string): boolean {
  const normal = normalName(name);
  return DENIED.some((pattern) => pattern.test(normal));
}

/** Whether a field name may never be stored in a guest draft: the denied names, and contact details. */
export function isDeniedGuestField(name: string): boolean {
  return isDeniedField(name) || GUEST_DENIED.test(normalName(name));
}

/** The values a draft may keep: allowed names with a text (at most 5,000 characters, the longest text a form takes), number or yes/no value. */
export function draftValues(values: Record<string, unknown>, owner?: string): DraftValues {
  const denied = owner === GUEST ? isDeniedGuestField : isDeniedField;
  const kept: DraftValues = {};
  for (const [name, value] of Object.entries(values)) {
    if (denied(name)) continue;
    if (typeof value === 'string') kept[name] = value.slice(0, MAX_TEXT);
    else if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) kept[name] = value;
  }
  return kept;
}

/** `<firebase uid>:<form id>`: one user never reads another's drafts. */
export function draftKey(owner: string, formId: string): string {
  if (!owner || !formId || owner.includes(':')) throw new Error('A draft needs an owner without ":" and a form ID');
  return `${owner}:${formId}`;
}

const ttl = (key: string) => (key.startsWith(`${GUEST}:`) ? GUEST_TTL_MS : DRAFT_TTL_MS);
const expired = (record: DraftRecord, now: number) =>
  !Number.isFinite(record.saved_at) || record.saved_at > now + 60_000 || now - record.saved_at > ttl(String(record.key));
const withinLimit = (work: Promise<unknown>) =>
  Promise.race([work.catch(() => {}), new Promise<void>((resolve) => setTimeout(resolve, CLEANUP_LIMIT_MS))]);

/** The drafts of the forms. Storage failures never reach a form: a draft is a convenience. */
export class DraftStore {
  private opened: Promise<void> | undefined;

  constructor(
    private readonly backend: DraftBackend,
    private readonly now: () => number = Date.now,
  ) {}

  /** The first call purges every expired draft (of any user). */
  private open(): Promise<void> {
    return (this.opened ??= (async () => {
      const now = this.now();
      for (const record of await this.backend.all()) {
        if (expired(record, now)) await this.backend.delete(record.key);
      }
    })().catch(() => {}));
  }

  async load(owner: string, formId: string): Promise<DraftValues | null> {
    try {
      await this.open();
      const key = draftKey(owner, formId);
      const record = await this.backend.get(key);
      if (!record) return null;
      if (expired(record, this.now())) {
        await this.backend.delete(key);
        return null;
      }
      const values = draftValues(record.values ?? {}, owner);
      return Object.keys(values).length > 0 ? values : null;
    } catch {
      return null;
    }
  }

  async save(owner: string, formId: string, values: Record<string, unknown>): Promise<void> {
    try {
      await this.open();
      const key = draftKey(owner, formId);
      const kept = draftValues(values, owner);
      if (Object.keys(kept).length === 0) return await this.backend.delete(key);
      await this.backend.put({ key, values: kept, saved_at: this.now() });
    } catch {
      // Full or blocked storage: the form works without its draft.
    }
  }

  async remove(owner: string, formId: string): Promise<void> {
    try {
      await this.backend.delete(draftKey(owner, formId));
    } catch {
      // Nothing to remove, or storage unavailable.
    }
  }

  /** Every draft of one owner (the guest's, at sign-in and sign-up). */
  async removeOwner(owner: string): Promise<void> {
    try {
      const prefix = `${owner}:`;
      for (const record of await this.backend.all()) {
        if (String(record.key).startsWith(prefix)) await this.backend.delete(record.key);
      }
    } catch {
      // Storage unavailable: guest drafts still expire within a day.
    }
  }

  /** Every draft of every user (sign-out). */
  async clear(): Promise<void> {
    try {
      await this.backend.clear();
    } catch {
      // The session's own delete of the database follows.
    }
  }
}

/**
 * Saves a form's draft 1 s after its last change. A sign-out drops what is pending, stops this saver for good and
 * clears the store, so nothing is written after the session's clean-up deletes the database. The clean-up waits
 * at most 2 s for IndexedDB: a stuck database never holds sign-out up (the delete of the database follows anyway).
 */
export class DraftSaver {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending: (() => Promise<void>) | undefined;
  private writing: Promise<void> = Promise.resolve();
  private stopped = false;
  /** What is stored now (key and values), so an unchanged draft is not written again and keeps its age. */
  private stored: string | undefined;
  private readonly unregister: () => void;

  /** registerCleanup: the session's sign-out clean-up list (src/state/session-cleanup.ts). */
  constructor(
    private readonly store: DraftStore,
    registerCleanup: (cleanup: () => Promise<void>) => () => void,
    private readonly delayMs = 1000,
  ) {
    this.unregister = registerCleanup(async () => {
      this.stopped = true;
      this.cancel();
      await withinLimit(this.writing.then(() => this.store.clear()));
    });
  }

  /** The draft just restored into the form: the same values are not saved again. */
  remember(owner: string, formId: string, values: Record<string, unknown>): void {
    this.stored = snapshot(owner, formId, draftValues(values, owner));
  }

  schedule(owner: string, formId: string, values: Record<string, unknown>): void {
    if (this.stopped) return;
    // Copied now: later edits of the form's object never change what is saved.
    const kept = draftValues(values, owner);
    const next = snapshot(owner, formId, kept);
    this.cancel();
    if (next === this.stored) return;
    this.pending = async () => {
      await this.store.save(owner, formId, kept);
      this.stored = next;
    };
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Writes the pending draft now. */
  flush(): Promise<void> {
    const save = this.stopped ? undefined : this.pending;
    this.cancel();
    if (save) this.writing = this.writing.then(save);
    return this.writing;
  }

  /** Drops the pending draft. */
  cancel(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
  }

  /** Resolves when no write is running. */
  idle(): Promise<void> {
    return this.writing;
  }

  dispose(): void {
    this.cancel();
    this.unregister();
  }
}

/** A comparable form of a draft: its key and its values in name order. */
function snapshot(owner: string, formId: string, values: DraftValues): string {
  return JSON.stringify([owner, formId, Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))]);
}

/** Records in memory (tests). */
export function memoryDraftBackend(records: DraftRecord[] = []): DraftBackend {
  const map = new Map(records.map((record) => [record.key, structuredClone(record)]));
  return {
    all: async () => [...map.values()].map((record) => structuredClone(record)),
    get: async (key) => (map.has(key) ? structuredClone(map.get(key)!) : undefined),
    put: async (record) => void map.set(record.key, structuredClone(record)),
    delete: async (key) => void map.delete(key),
    clear: async () => map.clear(),
  };
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/**
 * The records in IndexedDB. A connection is opened per call and closed after it, and closed at once when another
 * tab or the sign-out deletes the database, so that delete is never blocked.
 */
export function indexedDbDraftBackend(factory: IDBFactory): DraftBackend {
  const connect = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DRAFTS_DATABASE, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'key' });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('blocked'));
    });
  async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await connect();
    try {
      const tx = db.transaction(STORE, mode);
      const committed = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('aborted'));
      });
      const result = await done(action(tx.objectStore(STORE)));
      await committed;
      return result;
    } finally {
      db.close();
    }
  }
  return {
    all: () => run('readonly', (store) => store.getAll() as IDBRequest<DraftRecord[]>),
    get: (key) => run('readonly', (store) => store.get(key) as IDBRequest<DraftRecord | undefined>),
    put: async (record) => void (await run('readwrite', (store) => store.put(record))),
    delete: async (key) => void (await run('readwrite', (store) => store.delete(key))),
    clear: async () => void (await run('readwrite', (store) => store.clear())),
  };
}

let browserStore: DraftStore | null | undefined;

/** The drafts of this page, or null without IndexedDB (server, private modes that block it). */
export function browserDrafts(): DraftStore | null {
  if (browserStore === undefined) browserStore = typeof indexedDB === 'undefined' ? null : new DraftStore(indexedDbDraftBackend(indexedDB));
  return browserStore;
}
