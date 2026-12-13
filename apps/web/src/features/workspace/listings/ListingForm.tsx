'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useReducer, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { call } from '../../../api/client';
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';
import { formatCount } from '../../../lib/format';
import type { Messages } from '../../../lib/messages';
import type { DraftValues } from '../../../platform/drafts';
import { queryKeys } from '../../../state/query';
import { useSession } from '../../../state/session';
import { useDraft } from '../../../state/use-draft';
import { UploadQueue } from '../../documents/upload-queue';
import { listingDocumentsTransport, UPLOAD_TIMEOUT_MS, xhrFetch } from '../../documents/upload-transport';
import { Uploader } from '../../documents/Uploader';
import { Field, fieldId } from '../../onboarding/Field';
import { PinFields, PlaceSelects, Select } from '../FormParts';
import { IntentKeys } from '../intent';
import { LoadError, Loading, useLocations } from '../parts';
import {
  attributeFields,
  CATEGORIES,
  createBody,
  draftOf,
  EMPTY_LISTING,
  firstIncomplete,
  goesLiveAtOnce,
  hasInput,
  keepsIntent,
  listingTypesFor,
  mergeValues,
  propertyTypesFor,
  restoredValues,
  sendProblemOf,
  stepOf,
  stepProblems,
  stepsFor,
  updateBody,
  valuesOf,
  withChoice,
  type Field as FormField,
  type FieldRefusal,
  type ListingDocType,
  type ListingValues,
  type SendProblem,
  type Step,
} from './form';
import { DOCUMENTS_ID, FIELD_ORDER, labelOf, LiveValues, problemText, Review, targetOf } from './ListingFormParts';
import { changeState, stageOf, viasOf, type Stage, type Via } from './model';

type Texts = Messages['workspace']['listingForm'];
type DocumentMetadata = components['schemas']['ListingDocumentMetadata'];
type Sent = { kind: 'created'; id: string } | { kind: 'saved' | 'sentForReview' };
type FormProblem = Exclude<SendProblem['kind'], 'fields'> | 'nothingChanged';
type TextField = Exclude<keyof ListingValues, 'listed_via' | 'place_mode' | 'fee_accepted'>;

/** An agent's documents: the owner's authorisation letter or a title deed in the agent's name; one is enough. */
const DOCUMENTS: readonly ListingDocType[] = ['owner_authorisation', 'title_deed'];
const slotOf = (docType: ListingDocType) => ({ grantId: 'listing', docType });
const FORM_ID = 'listing-new';
const TITLE_ID = 'listing-step-title';
const SENT_ID = 'listing-sent';

/** Why a listing cannot be changed now, or null. A live listing takes one change set at a time. */
function lockedText(t: Texts['edit'], stage: Stage, changeOpen: boolean): string | null {
  switch (stage) {
    case 'needsChanges':
      return null;
    case 'live':
      return changeOpen ? t.changeOpen : null;
    case 'inReview':
      return t.lockedInReview;
    case 'expired':
      return t.lockedExpired;
    case 'sold':
    case 'rented':
    case 'withdrawn':
      return t.lockedEnded;
    default:
      return t.locked;
  }
}

/**
 * A new listing (id null) or a change of one of the caller's listings (W6), as the app's listing form: the steps, the
 * attribute matrix, places and pin, the deed number (memory only) and the documents (the W4 uploader); one
 * Idempotency-Key per submit intent. What is typed for a new listing is kept as a draft in this browser for 7 days
 * (never the deed number or a document) and dropped once it is sent. A change of a live listing opens a change set:
 * the live values stay until a reviewer approves it (price and description apply at once, as the API does).
 */
export function ListingForm(props: { id: string | null; mapsKey: string | null }) {
  const { store } = useSession();
  // Another user of the same browser starts with a new form: nothing typed, uploaded or refused is carried over.
  const uid = store.uid();
  return <UserListingForm key={uid ?? ''} uid={uid} {...props} />;
}

/** uid: the user this form was opened for, the only owner its draft is ever saved under. */
function UserListingForm({ id, mapsKey, uid }: { id: string | null; mapsKey: string | null; uid: string | null }) {
  const { state, store, config, locale, texts } = useSession();
  const t = texts.workspace.listingForm;
  const common = texts.workspace.common;
  const api = store.api;
  const client = useQueryClient();
  const keys = useRef(new IntentKeys());
  const editing = id !== null;
  const [values, setValues] = useState<ListingValues>(EMPTY_LISTING);
  /** The listing as last read: what is sent is the difference, with its version. */
  const [base, setBase] = useState<{ version: number; values: ListingValues } | null>(null);
  const [step, setStep] = useState<Step>(editing ? 'review' : 'type');
  const [attempted, setAttempted] = useState<ReadonlySet<Step>>(new Set());
  const [refused, setRefused] = useState<Partial<Record<FormField, FieldRefusal>>>({});
  const [summary, setSummary] = useState(false);
  const [problem, setProblem] = useState<FormProblem | null>(null);
  /** The uploaded documents: a replacement takes the place of one only once it is uploaded too. */
  const [uploaded, setUploaded] = useState<Partial<Record<ListingDocType, DocumentMetadata>>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [restored, setRestored] = useState(false);
  const touched = useRef(false);
  const focus = useRef<string | null>(null);
  const startOver = useRef<HTMLDialogElement>(null);
  const [, uploadChanged] = useReducer((count: number) => count + 1, 0);
  const tree = useLocations();

  const queue = useMemo(() => {
    const transport = listingDocumentsTransport(config.apiBaseUrl ?? '', (onProgress) => {
      const fetch = store.uploadFetch(xhrFetch(onProgress), UPLOAD_TIMEOUT_MS);
      if (!fetch) throw new ApiError('network', 0);
      return fetch;
    });
    return new UploadQueue<DocumentMetadata, ListingDocType>({
      transport: async (request) => {
        const document = await transport(request);
        if (!request.signal.aborted) setUploaded((current) => ({ ...current, [request.docType]: document }));
        return document;
      },
      onChange: uploadChanged,
    });
  }, [store, config.apiBaseUrl]);
  // The page closes, or the session ends: every upload stops and its file is let go.
  useEffect(() => () => queue.cancelAll(), [queue]);

  const listing = useQuery({
    queryKey: queryKeys.ownListing(id ?? ''),
    queryFn: () => call(api!.GET('/properties/{property_id}', { params: { path: { property_id: id! } } })),
    enabled: editing && state.status === 'signedIn' && api !== null,
  });
  const detail = listing.data?.owner_view ? listing.data : null;
  const view = detail?.owner_view ?? null;
  // The first read fills the form; a later one (another device saved) keeps only what was typed here.
  if (detail && view && base?.version !== (view.version ?? 0)) {
    const read = valuesOf(detail);
    setBase({ version: view.version ?? 0, values: read });
    setValues(base ? mergeValues(base.values, values, read) : read);
  }

  const vias = state.status === 'signedIn' ? viasOf(state.me.role_grants) : [];
  if (!editing && vias.length > 0 && !vias.includes(values.listed_via as Via)) setValues({ ...values, listed_via: vias[0]! });

  // The draft is read once the places are (its places are checked against them); an untouched form leaves none.
  const draftReady = state.status === 'signedIn' && !editing && vias.length > 0 && sent === null && (tree.isSuccess || tree.isError);
  const draft = useMemo(() => (hasInput(values) ? draftOf(values, step) : {}), [values, step]);
  const discardDraft = useDraft(draftReady ? uid : null, FORM_ID, draft, (saved: DraftValues) => {
    if (touched.current) return;
    const back = restoredValues(saved, tree.data ?? null);
    setValues((current) => ({ ...back.values, listed_via: current.listed_via }));
    setStep(back.step);
    setRestored(true);
  });

  // After a move between steps, to a refused field or to the result, the focus follows.
  useEffect(() => {
    const target = focus.current && document.getElementById(focus.current);
    if (!target) return;
    focus.current = null;
    target.focus();
  });

  if (state.status !== 'signedIn') return null;
  const frame = (children: ReactNode) => (
    <section className="listing-form" aria-labelledby="listing-form-title">
      <p>
        <a href={`/${locale}/workspace/listings${editing ? `/${id}` : ''}`}>{editing ? t.openListing : t.back}</a>
      </p>
      <h1 id="listing-form-title">{editing ? t.editTitle : t.newTitle}</h1>
      {children}
    </section>
  );

  if (!editing && vias.length === 0) {
    return frame(
      <div className="notice">
        <p>{t.sendProblems.roleNotApproved}</p>
        <a href={`/${locale}/verification`}>{t.verificationLink}</a>
      </div>,
    );
  }
  if (editing && listing.isPending) return <Loading text={common.loading} />;
  if (editing && !detail) {
    const gone = listing.data || (listing.error instanceof ApiError && listing.error.status === 404);
    return frame(gone ? <p>{texts.workspace.manage.notAvailableBody}</p> : <LoadError title={common.loadError} retry={common.retry} onRetry={() => void listing.refetch()} />);
  }

  const stage = view ? stageOf(view) : null;
  const live = stage === 'live';
  const liveValues = live && detail && <LiveValues texts={texts} locale={locale} detail={detail} />;
  if (sent) {
    return frame(
      <>
        <div id={SENT_ID} role="status" tabIndex={-1}>
          <p className="notice">{sent.kind === 'created' ? t.created : t.edit[sent.kind]}</p>
        </div>
        {sent.kind === 'created' && <p>{t.createdNext}</p>}
        {stage === 'needsChanges' && <p>{t.edit.directNote}</p>}
        {sent.kind === 'sentForReview' && liveValues}
        <p>
          <a href={`/${locale}/workspace/listings/${sent.kind === 'created' ? sent.id : id}`}>{t.openListing}</a>
        </p>
      </>,
    );
  }
  const locked = view && stage ? lockedText(t.edit, stage, changeState(view) === 'pending') : null;
  if (locked) return frame(<p className="notice">{locked}</p>);

  // The documents of an existing listing are on its own page.
  const steps = stepsFor({ selling: false, needsPhotoId: false }).filter((candidate) => !editing || candidate !== 'documents');
  const stored = DOCUMENTS.flatMap((type) => uploaded[type] ?? []);
  const context = { editing, selling: false, needsPhotoId: false, documents: stored.map((document) => document.doc_type) };
  const errorOf = (field: FormField): string | undefined => {
    const refusal = refused[field];
    if (refusal) return t.refusals[refusal];
    const at = stepOf(field);
    if (!attempted.has(at) || !stepProblems(values, at, context)[field]) return undefined;
    if (field === 'documents' && queue.busy()) return t.problems.uploading;
    if (field === 'pin' && editing) return t.problems.pinOnly;
    return problemText(t, field);
  };
  const hintOf = (field: FormField, help?: string) => [help, live && (goesLiveAtOnce(field) ? t.edit.liveNow : t.edit.toReview)].filter(Boolean).join(' ') || undefined;

  /** The API's last words about the changed fields go, and so does the last failure. */
  const clear = (fields: readonly FormField[]) => {
    touched.current = true;
    setProblem(null);
    setRefused(Object.fromEntries(Object.entries(refused).filter(([field]) => !fields.includes(field as FormField))));
  };
  const change = (next: Partial<ListingValues>, fields: readonly FormField[]) => {
    clear(fields);
    setValues({ ...values, ...next });
  };
  const dropDocuments = () => {
    queue.cancelAll();
    setUploaded({});
  };
  const goTo = (target: Step) => {
    setStep(target);
    focus.current = TITLE_ID;
  };
  /** Shows a step that needs work, on its first field that does. */
  const stop = (target: Step, fields: readonly string[]) => {
    setAttempted(new Set([...attempted, target]));
    setStep(target);
    const first = FIELD_ORDER.find((field) => fields.includes(field) && stepOf(field) === target);
    focus.current = first ? targetOf(first) : TITLE_ID;
  };
  const faults = (target: Step) => [...Object.keys(stepProblems(values, target, context)), ...Object.keys(refused).filter((field) => stepOf(field as FormField) === target)];

  function next() {
    const found = faults(step);
    if (found.length > 0) stop(step, found);
    else goTo(editing ? 'review' : steps[steps.indexOf(step) + 1]!);
  }

  async function send() {
    if (busy || queue.busy()) return;
    const bad = steps.find((candidate) => faults(candidate).length > 0) ?? firstIncomplete(values, context);
    if (bad) return stop(bad, faults(bad));
    const update = base ? updateBody(base.values, values, base.version) : null;
    if (editing && !update) return setProblem('nothingChanged');
    setBusy(true);
    setProblem(null);
    try {
      if (editing) {
        const answer = await api!.PATCH('/properties/{property_id}', { params: { path: { property_id: id } }, body: update! });
        await call(Promise.resolve(answer));
        setSent({ kind: answer.response.status === 202 ? 'sentForReview' : 'saved' });
        void client.invalidateQueries({ queryKey: queryKeys.ownListing(id) });
      } else {
        const documentIds = stored.map((document) => document.id);
        const body = createBody(values, documentIds);
        const key = keys.current.keyFor(JSON.stringify(body));
        const created = await call(api!.POST('/properties', { params: { header: { 'Idempotency-Key': key } }, body }));
        keys.current.settle({ keep: false });
        await discardDraft();
        setSent({ kind: 'created', id: created.id });
      }
      // The deed number and the files are not kept once sent.
      setValues((current) => ({ ...current, title_deed_number: '' }));
      dropDocuments();
      focus.current = SENT_ID;
      void client.invalidateQueries({ queryKey: queryKeys.myListingsAll });
    } catch (error) {
      keys.current.settle({ keep: keepsIntent(error) });
      const found = sendProblemOf(error, { editing });
      if (found.kind !== 'fields') {
        const readAgain = found.kind === 'stale' || found.kind === 'notEditable' || found.kind === 'changeSetOpen' ? await listing.refetch() : null;
        // "It has been read again" is said only once it was.
        const unread = found.kind === 'stale' && readAgain?.isError;
        setProblem(unread ? 'network' : found.kind);
        return;
      }
      if (found.fields.documents === 'documentGone') dropDocuments();
      setRefused(found.fields);
      setSummary(error instanceof ApiError && error.code === 'VALIDATION_FAILED');
      const names = Object.keys(found.fields) as FormField[];
      stop(steps.find((candidate) => names.some((field) => stepOf(field) === candidate)) ?? 'review', names);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (step === 'review') void send();
    else next();
  }

  function clearAll() {
    startOver.current?.close();
    dropDocuments();
    void discardDraft({ keepSaving: true });
    keys.current.settle({ keep: false });
    setValues({ ...EMPTY_LISTING, listed_via: values.listed_via });
    setAttempted(new Set());
    setRefused({});
    setProblem(null);
    setRestored(false);
    goTo('type');
  }

  const refusedList = summary ? FIELD_ORDER.filter((field) => refused[field]) : [];
  function problemMessage(kind: FormProblem): string {
    if (kind === 'nothingChanged') return t.edit.nothingChanged;
    if (editing && kind === 'network') return t.sendProblems.editNetwork;
    if (editing && kind === 'rateLimited') return t.sendProblems.editRate;
    return t.sendProblems[kind];
  }

  const input = (field: TextField, label: string, extra: { hint?: string; inputMode?: 'numeric' | 'decimal'; maxLength?: number; optional?: boolean; clears?: readonly FormField[] } = {}) => (
    <Field
      key={field}
      name={`listing.${field}`}
      label={extra.optional ? t.optional.replace('{label}', label) : label}
      value={values[field]}
      hint={hintOf(field, extra.hint)}
      error={errorOf(field)}
      inputMode={extra.inputMode}
      maxLength={extra.maxLength}
      autoComplete="off"
      // The deed number never goes to a browser's online spelling service.
      spellCheck={field === 'title_deed_number' ? false : undefined}
      // A deed number reads left to right in Arabic too; words follow their own language.
      dir={field === 'title_deed_number' ? 'ltr' : extra.inputMode ? undefined : 'auto'}
      disabled={busy}
      onChange={(event) => change({ [field]: event.target.value }, [field, ...(extra.clears ?? [])])}
    />
  );

  function fieldsOf(current: Step): ReactNode {
    switch (current) {
      case 'type':
        return (
          <>
            {!editing && vias.length > 1 && (
              <Select
                name="listing.listed_via"
                label={t.listedAs}
                value={values.listed_via}
                options={vias.map((via) => ({ id: via, label: t.via[via] }))}
                empty={t.choose}
                disabled={busy}
                onChange={(via) => via && change({ listed_via: via as Via }, [])}
              />
            )}
            <Select
              name="listing.category"
              label={t.category}
              value={values.category}
              options={CATEGORIES.map((category) => ({ id: category, label: texts.listing.categories[category] }))}
              empty={t.choose}
              error={errorOf('category')}
              disabled={busy || editing}
              onChange={(category) => change(withChoice(values, { category }), ['category', 'listing_type', 'property_type', 'title_deed_number'])}
            />
            <Select
              name="listing.listing_type"
              label={t.listingType}
              value={values.listing_type}
              options={listingTypesFor(values.category).map((deal) => ({ id: deal, label: texts.listing.purposes[deal] }))}
              empty={t.choose}
              error={errorOf('listing_type')}
              disabled={busy || !values.category}
              // A duplicate is the same deed, unit and deal: another deal is another listing.
              onChange={(deal) => change(withChoice(values, { listing_type: deal }), ['listing_type', 'property_type', 'title_deed_number'])}
            />
            <Select
              name="listing.property_type"
              label={t.propertyType}
              value={values.property_type}
              options={propertyTypesFor(values.category, values.listing_type).map((type) => ({ id: type, label: texts.listing.types[type] }))}
              empty={t.choose}
              error={errorOf('property_type')}
              disabled={busy || !values.listing_type}
              onChange={(type) => change(withChoice(values, { property_type: type }), ['property_type', 'area_sqm', 'land_sqm', 'beds', 'baths'])}
            />
            {!values.listing_type && <p className="hint">{values.category ? t.typeHint : t.dealHint}</p>}
            {live && <p className="hint">{t.edit.toReview}</p>}
          </>
        );
      case 'details': {
        const area = fieldId('listing.description');
        const error = errorOf('description');
        const hint = hintOf('description');
        return (
          <>
            {input('title', t.fields.title, { hint: t.fields.titleHelp, maxLength: 120 })}
            <div className="field">
              <label htmlFor={area}>{t.fields.description}</label>
              <textarea
                id={area}
                rows={6}
                dir="auto"
                maxLength={5000}
                value={values.description}
                disabled={busy}
                aria-invalid={error ? true : undefined}
                aria-describedby={[hint && `${area}-hint`, error && `${area}-error`].filter(Boolean).join(' ') || undefined}
                onChange={(event) => change({ description: event.target.value }, ['description'])}
              />
              {hint && (
                <p id={`${area}-hint`} className="hint">
                  {hint}
                </p>
              )}
              {error && (
                <p id={`${area}-error`} className="field__error">
                  {error}
                </p>
              )}
            </div>
            {input('price', t.fields.price, { hint: t.fields.priceHelp, inputMode: 'decimal' })}
            {attributeFields(values.property_type).map(({ field, rule }) => input(field, t.fields[field], { inputMode: 'numeric', optional: rule === 'optional' }))}
          </>
        );
      }
      case 'location':
        return (
          <>
            {tree.isError && <LoadError title={t.placesError} retry={common.retry} onRetry={() => void tree.refetch()} />}
            <PlaceSelects
              prefix="listing"
              tree={tree.data ?? []}
              locale={locale}
              texts={{ ...t.fields, choose: t.choose }}
              value={values}
              errors={{ governorate_id: errorOf('governorate_id'), wilayat_id: values.governorate_id ? errorOf('wilayat_id') : undefined }}
              disabled={busy || !tree.data}
              onChange={(place) => change(place, ['governorate_id', 'wilayat_id'])}
            />
            <fieldset className="fieldset">
              <legend>{t.pin.heading}</legend>
              {values.place_mode === 'pin' ? (
                <PinFields prefix="listing" mapsKey={mapsKey} texts={t.pin} lat={values.lat} lng={values.lng} error={errorOf('pin')} disabled={busy} onChange={(lat, lng) => change({ lat, lng }, ['pin'])} />
              ) : (
                input('address_text', t.fields.address, { hint: t.fields.addressHelp, maxLength: 200, clears: ['pin'] })
              )}
              {/* A change of an existing listing takes a pin only (the contract's PropertyUpdate). */}
              {!editing && (
                <div className="actions">
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={busy}
                    onClick={() => change({ place_mode: values.place_mode === 'pin' ? 'address' : 'pin', lat: '', lng: '', address_text: '' }, ['pin', 'address_text'])}
                  >
                    {values.place_mode === 'pin' ? t.pin.skip : t.pin.use}
                  </button>
                </div>
              )}
            </fieldset>
            {live && <p className="hint">{t.edit.toReview}</p>}
          </>
        );
      case 'deed':
        return (
          <>
            {input('title_deed_number', t.fields.title_deed_number, { hint: editing ? t.fields.deedOptional : t.fields.deedHelp, maxLength: 40 })}
            {refused.title_deed_number === 'duplicate' && (
              <p>
                <a href={`/${locale}/workspace/listings`}>{t.duplicateLink}</a>
              </p>
            )}
            {/* The duplicate answer is about the deed and the unit together. */}
            {input('unit_ref', t.fields.unit_ref, { hint: t.fields.unitHelp, maxLength: 40, optional: true, clears: ['title_deed_number'] })}
          </>
        );
      case 'documents': {
        const error = errorOf('documents');
        return (
          <div id={DOCUMENTS_ID} className="form" tabIndex={-1} role="group" aria-labelledby={TITLE_ID} aria-describedby={error ? `${DOCUMENTS_ID}-error` : undefined}>
            <p className="hint">{t.documentsBody}</p>
            {DOCUMENTS.map((type) => {
              const item = queue.get(slotOf(type));
              const name = texts.documents.types[type];
              return (
                <div key={type} className="listing-form__section">
                  <h3>{name}</h3>
                  {uploaded[type] && <p className="notice">{texts.documents.states.uploaded}</p>}
                  <Uploader
                    id={`listing-doc-${type}`}
                    name={name}
                    item={item}
                    texts={texts.documents}
                    locale={locale}
                    replace={uploaded[type] !== undefined}
                    onFile={(file) => {
                      clear(['documents']);
                      void queue.choose(slotOf(type), file);
                    }}
                    onRetry={() => void queue.retry(slotOf(type))}
                  />
                </div>
              );
            })}
            {error && (
              <p id={`${DOCUMENTS_ID}-error`} className="field__error">
                {error}
              </p>
            )}
          </div>
        );
      }
      default:
        return (
          <Review
            texts={texts}
            locale={locale}
            values={values}
            steps={steps}
            tree={tree.data ?? []}
            documents={stored.map((document) => texts.documents.types[document.doc_type])}
            editing={editing}
            disabled={busy}
            onEdit={goTo}
          />
        );
    }
  }

  const at = steps.indexOf(step);
  const uploadFailed = DOCUMENTS.some((type) => ['failed', 'refused'].includes(queue.get(slotOf(type)).status));
  return frame(
    <>
      <p className={live ? 'notice' : 'hint'}>{live ? t.edit.liveBanner : editing ? t.edit.directNote : t.draftNote}</p>
      {/* Always on the page, so the text put into it is announced. */}
      <div role="status">{restored && <p className="notice">{t.draftRestored}</p>}</div>
      {refusedList.length > 0 && (
        <div className="notice notice--error" role="alert">
          <p>{t.summaryTitle}</p>
          <ul className="listing-form__summary">
            {refusedList.map((field) => (
              <li key={field}>
                <a
                  href={`#${targetOf(field)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    stop(stepOf(field), [field]);
                  }}
                >
                  {`${labelOf(t, field)}: ${t.refusals[refused[field]!]}`}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {problem && (
        <div className="notice notice--error" role="alert">
          <p>{problemMessage(problem)}</p>
          {problem === 'roleNotApproved' && <a href={`/${locale}/verification`}>{t.verificationLink}</a>}
        </div>
      )}
      {liveValues}
      {!editing && (
        <>
          <ol className="listing-form__steps" aria-label={t.progressLabel}>
            {steps.map((candidate) => (
              <li key={candidate} aria-current={candidate === step ? 'step' : undefined}>
                {t.stages[candidate]}
              </li>
            ))}
          </ol>
          <p className="hint">{t.stepOf.replace('{current}', formatCount(at + 1, locale)).replace('{total}', formatCount(steps.length, locale))}</p>
        </>
      )}
      <form className="form" noValidate onSubmit={onSubmit}>
        <h2 id={TITLE_ID} tabIndex={-1}>
          {t.headings[step]}
        </h2>
        {fieldsOf(step)}
        {step === 'review' && queue.busy() && <p className="hint">{t.problems.uploading}</p>}
        {step === 'review' && uploadFailed && (
          <p className="notice notice--error" role="alert">
            {t.problems.uploadFailed}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="button" disabled={busy || (step === 'review' && queue.busy())}>
            {step !== 'review' ? t.next : editing ? (busy ? t.edit.saving : t.edit.save) : busy ? t.sending : t.submit}
          </button>
          {(editing ? step !== 'review' : at > 0) && (
            <button type="button" className="button button--secondary" disabled={busy} onClick={() => goTo(editing ? 'review' : steps[at - 1]!)}>
              {t.previous}
            </button>
          )}
          {!editing && hasInput(values) && (
            <button type="button" className="button button--secondary" disabled={busy} onClick={() => startOver.current?.showModal()}>
              {t.startOver}
            </button>
          )}
        </div>
      </form>
      <dialog ref={startOver} className="confirm-dialog" aria-labelledby="start-over-title" aria-describedby="start-over-body">
        <h2 id="start-over-title">{t.startOverTitle}</h2>
        <p id="start-over-body">{t.startOverBody}</p>
        <div className="actions">
          <button type="button" className="button" onClick={clearAll}>
            {t.startOver}
          </button>
          <button type="button" className="button button--secondary" onClick={() => startOver.current?.close()}>
            {t.startOverKeep}
          </button>
        </div>
      </dialog>
    </>,
  );
}
