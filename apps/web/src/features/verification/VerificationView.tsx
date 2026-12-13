'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { call, newIdempotencyKey, type ApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { useSession } from '../../state/session';
import { formatDate, formatNumber, Uploader } from '../documents/Uploader';
import { UploadQueue, type DocumentMetadata, type Slot } from '../documents/upload-queue';
import { documentsTransport, UPLOAD_TIMEOUT_MS, xhrFetch } from '../documents/upload-transport';
import { canSend, documentRows, mainAction, roleTitle, withUploaded, type DocumentRow, type Grant } from './model';

type SendError = keyof Messages['verification']['sendErrors'];
type Loaded = { grants: Grant[]; documents: DocumentMetadata[] };

/** What a failed submit or resubmit tells the user, and whether the page reloads and the key is dropped. */
function sendProblem(error: unknown): { message: SendError; reload: boolean; newKey: boolean } {
  if (!(error instanceof ApiError) || error.kind !== 'response') return { message: 'generic', reload: false, newKey: false };
  if (error.status === 429) return { message: 'rateLimited', reload: false, newKey: false };
  if (error.details.some((detail) => detail.code === 'DOCUMENTS_INCOMPLETE')) return { message: 'incomplete', reload: true, newKey: true };
  if (error.status === 409 && error.code !== 'IDEMPOTENCY_IN_PROGRESS') return { message: 'changed', reload: true, newKey: true };
  if (error.status === 404) return { message: 'changed', reload: true, newKey: true };
  return { message: 'generic', reload: false, newKey: error.status === 422 || error.status === 400 };
}

/**
 * The verification status of the signed-in user (GET /me/verification and GET /me/documents): per grant its state,
 * its documents with their state and reason, uploads for the documents that are open, and the next step.
 */
export function VerificationView() {
  const { store, config, locale, texts } = useSession();
  const api = store.api;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [, changed] = useReducer((count: number) => count + 1, 0);

  const queue = useMemo(() => {
    const base = config.apiBaseUrl;
    const transport = documentsTransport(base ?? '', (onProgress) => {
      const fetch = store.uploadFetch(xhrFetch(onProgress), UPLOAD_TIMEOUT_MS);
      if (!fetch) throw new ApiError('network', 0);
      return fetch;
    });
    return new UploadQueue({ transport, onChange: changed });
  }, [store, config.apiBaseUrl]);
  // The page closes, or the session ends (the gate removes this view): every upload stops and its file is let go.
  useEffect(() => () => queue.cancelAll(), [queue]);

  const fetchStatus = useCallback(async (): Promise<Loaded> => {
    if (!api) throw new ApiError('network', 0);
    const [verification, documents] = await Promise.all([call(api.GET('/me/verification')), call(api.GET('/me/documents'))]);
    return { grants: verification.grants, documents: documents.items };
  }, [api]);

  useEffect(() => {
    let live = true;
    fetchStatus().then(
      (status) => live && setLoaded(status),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [fetchStatus]);

  /** Reads the status again (Try again, and after a submit or resubmit). */
  const load = useCallback(async () => {
    setFailed(false);
    try {
      setLoaded(await fetchStatus());
    } catch {
      setFailed(true);
    }
  }, [fetchStatus]);

  const t = texts.verification;
  if (failed && !loaded) {
    return (
      <div className="notice notice--error" role="alert">
        <p>{t.loadError}</p>
        <button type="button" className="button" onClick={() => void load()}>
          {t.retry}
        </button>
      </div>
    );
  }
  if (!loaded || !api) {
    return (
      <p role="status" aria-busy="true">
        {texts.session.loading}
      </p>
    );
  }
  const grants = loaded.grants.filter((grant) => documentRows(grant, []) !== null);
  if (grants.length === 0) return <p>{t.empty}</p>;

  const uploaded = (document: DocumentMetadata) => setLoaded((current) => current && { ...current, documents: withUploaded(current.documents, document) });

  return (
    <div className="grants">
      {grants.map((grant) => (
        <GrantCard key={grant.grant_id} api={api} grant={grant} documents={loaded.documents} queue={queue} locale={locale} texts={texts} onUploaded={uploaded} onReload={load} />
      ))}
    </div>
  );
}

/** The label of a reason code; a code this build does not know reads as "Other". */
function reasonLabel(code: string, d: Messages['documents']): string {
  return Object.hasOwn(d.reasons, code) ? d.reasons[code as keyof typeof d.reasons] : d.reasons.OTHER;
}

function GrantCard({
  api,
  grant,
  documents,
  queue,
  locale,
  texts,
  onUploaded,
  onReload,
}: {
  api: ApiClient;
  grant: Grant;
  documents: DocumentMetadata[];
  queue: UploadQueue;
  locale: Locale;
  texts: Messages;
  onUploaded(document: DocumentMetadata): void;
  onReload(): Promise<void>;
}) {
  const t = texts.verification;
  const d = texts.documents;
  const rows = documentRows(grant, documents)!;
  const action = mainAction(grant);
  const uploadedCount = rows.filter((row) => row.current).length;
  const [expiries, setExpiries] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<SendError | null>(null);
  const key = useRef<string | null>(null);
  const titleId = `grant-${grant.grant_id}`;
  const ready = canSend(grant, rows) && !queue.busy();

  async function choose(row: DocumentRow, file: File) {
    const slot: Slot = { grantId: grant.grant_id, docType: row.type };
    setProblem(null);
    await queue.choose(slot, file, { expiryRequired: row.expiryTracked, expiryDate: expiries[row.type] });
    const item = queue.get(slot);
    if (item.status === 'done') onUploaded(item.document);
  }

  async function retry(row: DocumentRow) {
    const slot: Slot = { grantId: grant.grant_id, docType: row.type };
    await queue.retry(slot);
    const item = queue.get(slot);
    if (item.status === 'done') onUploaded(item.document);
  }

  async function send() {
    if (!ready || sending) return;
    setSending(true);
    setProblem(null);
    // One key per intent: kept for a retry of the same send, dropped once it is answered for good.
    const idempotencyKey = (key.current ??= newIdempotencyKey());
    const options = { params: { header: { 'Idempotency-Key': idempotencyKey } }, body: { grant_id: grant.grant_id } };
    try {
      await call(action === 'resubmit' ? api.POST('/me/verification/resubmit', options) : api.POST('/me/verification/submit', options));
      key.current = null;
      await onReload();
    } catch (error) {
      const { message, reload, newKey } = sendProblem(error);
      if (newKey) key.current = null;
      setProblem(message);
      if (reload) await onReload();
    } finally {
      setSending(false);
    }
  }

  const state = Object.hasOwn(t.states, grant.state) ? t.states[grant.state as keyof typeof t.states] : null;
  const missing = action === 'submit' || action === 'resubmit' ? !ready : false;
  const blockedId = `${titleId}-blocked`;

  return (
    <section className="grant" aria-labelledby={titleId}>
      <h2 id={titleId}>{roleTitle(grant, t.roles)}</h2>
      {state && <p className="grant__state">{state}</p>}
      <p className="grant__progress">
        <progress className="grant__bar" max={rows.length} value={uploadedCount} aria-hidden="true" />
        {t.progress.replace('{done}', formatNumber(uploadedCount, locale)).replace('{total}', formatNumber(rows.length, locale))}
      </p>
      {grant.role_subtype === 'development' && <p className="hint">{t.fourEyes}</p>}
      {grant.reason && <p>{d.reason.replace('{reason}', reasonLabel(grant.reason.code, d))}</p>}

      <h3>{t.documentsTitle}</h3>
      <ul className="doc-list">
        {rows.map((row) => {
          const id = `doc-${grant.grant_id}-${row.type}`;
          const current = row.current;
          const status = current ? d.states[current.state] : d.notUploaded;
          const reason = current?.state === 'rejected' && current.rejection_reason_code ? reasonLabel(current.rejection_reason_code, d) : null;
          const attention = current?.state === 'rejected' || current?.state === 'expired';
          return (
            <li key={row.type}>
              <section className={attention ? 'doc-tile doc-tile--attention' : 'doc-tile'} data-state={current?.state ?? 'none'} aria-labelledby={`${id}-title`}>
                <h4 id={`${id}-title`}>{d.types[row.type]}</h4>
                <p className="hint">{d.descriptions[row.type]}</p>
                <p className="doc-tile__state">{status}</p>
                {reason && <p>{d.reason.replace('{reason}', reason)}</p>}
                {current?.expiry_date && <p className="hint">{d.expires.replace('{date}', formatDate(current.expiry_date, locale))}</p>}
                {row.open && (
                  <Uploader
                    id={id}
                    name={d.types[row.type]}
                    currentState={current?.state ?? null}
                    item={queue.get({ grantId: grant.grant_id, docType: row.type })}
                    texts={d}
                    locale={locale}
                    replace={Boolean(current)}
                    expiry={row.expiryTracked ? { value: expiries[row.type] ?? '', onChange: (value) => setExpiries((all) => ({ ...all, [row.type]: value })) } : null}
                    onFile={(file) => void choose(row, file)}
                    onRetry={() => void retry(row)}
                  />
                )}
              </section>
            </li>
          );
        })}
      </ul>

      {action !== 'none' && <h3>{t.nextTitle}</h3>}
      {action === 'submit' && <p>{t.uploadReady}</p>}
      {action === 'resubmit' && <p>{t.resubmitReady}</p>}
      {action === 'wait' && (
        <>
          <p>{t.waiting}</p>
          <p className="hint">{t.reviewHours}</p>
        </>
      )}
      {action === 'reapply' && grant.reapply_after && <p>{t.reapply.replace('{date}', formatDate(grant.reapply_after, locale))}</p>}
      {action === 'support' && <p>{t.support}</p>}
      {(action === 'submit' || action === 'resubmit') && (
        <div className="grant__send">
          <div role="alert" className={problem ? 'notice notice--error' : undefined}>
            {problem && t.sendErrors[problem]}
          </div>
          {missing && (
            <p id={blockedId} className="hint">
              {action === 'submit' ? t.incomplete : t.attention}
            </p>
          )}
          <button type="button" className="button" disabled={!ready || sending} aria-describedby={missing ? blockedId : undefined} onClick={() => void send()}>
            {sending ? t.sending : action === 'submit' ? t.submit : t.resubmit}
          </button>
        </div>
      )}
    </section>
  );
}
