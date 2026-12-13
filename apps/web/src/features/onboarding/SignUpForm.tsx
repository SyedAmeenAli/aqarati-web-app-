'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { call } from '../../api/client';
import { GUEST, type DraftValues } from '../../platform/drafts';
import { useSession } from '../../state/session';
import { useDraft } from '../../state/use-draft';
import { Icon } from '../../components/shell/Icon';
import { AddressFields } from './AddressFields';
import { isCommonPassword, loadBlocklist } from './blocklist';
import { PasswordLive, PhoneLive, phoneDigits, RetypeLive } from './LiveRules';
import type { Problem } from './errors';
import { Field, fieldId } from './Field';
import { Registration } from './registration';
import { leaveShortSignUp, SOCIAL_PURPOSE, validateSocialSignUp } from './social';
import {
  EMPTY_VALUES,
  invitationAcceptance,
  normaliseEmail,
  pathFields,
  PURPOSE_SLUG,
  signUpRequest,
  validateInvitation,
  validateSignUp,
  type FieldErrors,
  type Purpose,
  type SignUpValues,
} from './rules';

const SERVICE_TYPES = ['interior', 'exterior', 'both'] as const;
const noSubscription = () => () => {};
const ADDRESS = 'organization.address.';
/** The error key (request path) of a form value; the value's own name otherwise. */
const ERROR_KEY: Partial<Record<keyof SignUpValues, string>> = {
  company_name: 'organization.name',
  cr_number: 'organization.cr_number',
  licence_number: 'organization.licence_number',
  governorate_id: `${ADDRESS}wilayat_id`,
  wilayat_id: `${ADDRESS}wilayat_id`,
  area_id: `${ADDRESS}area_id`,
  address_line: `${ADDRESS}address_line`,
};
const errorKey = (name: keyof SignUpValues) => ERROR_KEY[name] ?? name;
/** Never in a draft: the password, its retype and the consent (given again on every visit). */
const NOT_DRAFTED: ReadonlySet<keyof SignUpValues> = new Set(['password', 'retype', 'consent']);

/** The values a draft keeps: the filled fields, never the password. */
function draftOf(values: SignUpValues): Partial<SignUpValues> {
  return Object.fromEntries(Object.entries(values).filter(([name, value]) => !NOT_DRAFTED.has(name as keyof SignUpValues) && value !== ''));
}

/** A saved draft put back into the fields still empty (typing before it loaded wins); text fields of this form only. */
function withDraft(current: SignUpValues, saved: DraftValues): SignUpValues {
  const next = { ...current };
  for (const [name, value] of Object.entries(saved)) {
    const field = name as keyof SignUpValues;
    if (!Object.hasOwn(EMPTY_VALUES, field) || NOT_DRAFTED.has(field) || typeof value !== 'string' || typeof EMPTY_VALUES[field] !== 'string') continue;
    if (current[field] === '') (next as Record<string, unknown>)[field] = value;
  }
  return next;
}

/**
 * The sign-up form of one path (the same fields and rules as the mobile forms), or the form of an invitation.
 * Firebase gets the email and password; the API gets the role fields with the new ID token. A sign-up form's
 * fields are kept as a guest draft in this browser for a day (never the password, the email or the phone), deleted
 * once the account is created or anyone signs in. Rendered in the browser
 * only: the button works once the page runs there.
 */
export function SignUpForm({ purpose, invitation }: { purpose?: Purpose; invitation?: { token: string; emailHint: string } }) {
  const { state, store, account, locale, texts } = useSession();
  const router = useRouter();
  const all = texts.onboarding;
  const t = all.form;
  // After a Google or Apple sign-in without an account (T342): the short end-user sign-up, names filled in, no
  // email or password (Firebase has the user). Followed live: the sign-in can start on this very page.
  const social = useSyncExternalStore(store.subscribe, () => (purpose === SOCIAL_PURPOSE && !invitation ? store.socialSignup() : null), () => null);
  const registered = useRef(false);
  // A deferred removal of the half-made user, cancelled when the form mounts again (StrictMode in development).
  const leaving = useRef<{ cancel(): void } | null>(null);
  const [values, setValues] = useState<SignUpValues>(EMPTY_VALUES);
  // The provider's names fill the fields once, when the short sign-up opens (state adjusted while rendering).
  const [named, setNamed] = useState<typeof social>(null);
  if (social && social !== named) {
    setNamed(social);
    setValues((current) => ({ ...current, first_name: social.firstName, last_name: social.lastName }));
  }
  const [reveal, setReveal] = useState({ password: false, retype: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<Problem | 'blocklist' | null>(null);
  const [busy, setBusy] = useState(false);
  // A Firebase user exists and its API call failed in a way that may be retried: the fields stay as sent.
  const [locked, setLocked] = useState(false);
  const registration = useRef<Registration<object> | null>(null);
  const mounted = useRef(true);
  // False in the server HTML and while hydrating: typing before then would be lost, so the fields wait.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const off = locked || !ready;
  const fields = purpose ? pathFields(purpose) : { agency: false, company: false, addressRequired: false, serviceType: false };
  const business = Boolean(invitation) || purpose !== 'user_to_shop';
  const api = store.registrationApi;
  const unavailable = !account || !api;
  // Filled before sign-in: the drafts' guest owner (there is no Firebase user yet), without contact details. An
  // invitation form has no draft: it belongs to one invited person.
  const draftId = !invitation && !social && purpose ? `signup:${PURPOSE_SLUG[purpose]}` : null;
  const drafted = useMemo(() => draftOf(values), [values]);
  const discardDraft = useDraft(ready ? GUEST : null, draftId, drafted, (saved) => setValues((current) => withDraft(current, saved)));

  useEffect(() => {
    if (state.status !== 'signedIn') return;
    // A new account waits for its phone code; an invitation page keeps a signed-in visitor to show its notice.
    if (state.me.user.account_state === 'otp_pending') router.replace(`/${locale}/verify-phone`);
    else if (!invitation) router.replace(`/${locale}/account`);
  }, [state, invitation, locale, router]);

  const set = (name: keyof SignUpValues, value: string | boolean) => {
    setValues((current) => ({ ...current, [name]: value }));
    // An edited field loses its error (a server one included).
    const key = errorKey(name);
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };
  const errorText = (key: string) => (errors[key] ? all.errors[errors[key]!] : undefined);

  /** The show/hide control of a password field: the field's own type is what changes, nothing else. */
  const revealButton = (name: 'password' | 'retype') => (
    <button
      type="button"
      className="field__reveal"
      aria-pressed={reveal[name]}
      aria-label={reveal[name] ? all.split.hidePassword : all.split.showPassword}
      disabled={off}
      onClick={() => setReveal((current) => ({ ...current, [name]: !current[name] }))}
    >
      <Icon name={reveal[name] ? 'eye-off' : 'eye'} />
    </button>
  );

  /** The boxed, iconed look of the sign-up page; the invitation page keeps the plain fields. */
  const look = (icon: string, prefix?: string) => (invitation ? {} : { icon, prefix });

  const text = (name: keyof SignUpValues, label: string, more: Record<string, unknown> = {}) => (
    <Field
      name={errorKey(name)}
      label={label}
      value={values[name] as string}
      onChange={(event) => set(name, event.target.value)}
      error={errorText(errorKey(name))}
      disabled={off}
      {...more}
    />
  );

  function registrationFor(): Registration<object> {
    return (registration.current ??= new Registration<object>({
      auth: account!,
      invitation: Boolean(invitation),
      languageCode: locale,
      send: (body, key) =>
        invitation
          ? call(api!.POST('/invitations/{token}/accept', { params: { path: { token: invitation.token }, header: { 'Idempotency-Key': key } }, body: body as never }))
          : call(api!.POST('/auth/sign-up', { params: { header: { 'Idempotency-Key': key } }, body: body as never })),
    }));
  }

  /** Registered: the session has read GET /me (otp_pending) and the page moves on to the phone code. */
  function signedUp() {
    if (store.getState().status === 'signedIn') return;
    // GET /me failed: the account exists; Try again reads it again (as on mobile, a retryable failure).
    setLocked(true);
    setProblem('network');
    setBusy(false);
  }

  async function finish(result: Awaited<ReturnType<Registration<object>['submit']>>) {
    if (result.ok) {
      registered.current = true;
      setValues((current) => ({ ...current, password: '', retype: '' }));
      await discardDraft();
      await store.endRegistration(true);
      return signedUp();
    }
    // The page was left meanwhile: nobody can retry, so the sign-up ends here.
    if (!result.retryable || !mounted.current) await store.endRegistration(false);
    // A server error on a field this form does not show: the generic message, as on mobile.
    const shown = Object.keys(result.fieldErrors).every((key) => document.getElementById(fieldId(key)));
    setLocked(result.retryable);
    setErrors(result.fieldErrors);
    setProblem(result.problem === 'validation' && !shown ? 'generic' : result.problem);
    setBusy(false);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || unavailable) return;
    setBusy(true);
    setProblem(null);
    if (social) {
      const found = validateSocialSignUp(values);
      setErrors(found);
      if (Object.keys(found).length > 0) {
        setBusy(false);
        requestAnimationFrame(() => document.querySelector<HTMLElement>('input[aria-invalid="true"], [aria-invalid="true"] input')?.focus());
        return;
      }
      return finish(await registrationFor().submitSignedIn(signUpRequest(SOCIAL_PURPOSE, values, locale)));
    }
    let isCommon: (password: string) => boolean;
    try {
      const list = await loadBlocklist();
      isCommon = (password) => isCommonPassword(list, password);
    } catch {
      setProblem('blocklist');
      setBusy(false);
      return;
    }
    const found = invitation ? validateInvitation(values, isCommon, invitation.emailHint) : validateSignUp(purpose!, values, isCommon);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setBusy(false);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('input[aria-invalid="true"], select[aria-invalid="true"], [aria-invalid="true"] input')?.focus());
      return;
    }
    const body = invitation ? invitationAcceptance(values, locale) : signUpRequest(purpose!, values, locale);
    store.beginRegistration();
    await finish(await registrationFor().submit(normaliseEmail(values.email), values.password, body));
  }

  async function onRetry() {
    setBusy(true);
    setProblem(null);
    if (registrationFor().canRetry) return finish(await registrationFor().retry());
    await store.refresh();
    return signedUp();
  }

  // Leaving the page with a sign-up still open ends it (the API's orphan job removes the Firebase user).
  useEffect(() => {
    mounted.current = true;
    leaving.current?.cancel();
    leaving.current = null;
    return () => {
      mounted.current = false;
      if (registration.current?.canRetry) void store.endRegistration(false);
      // A short sign-up left unfinished: the Google or Apple user goes (on the next task, unless the form remounts).
      leaving.current = leaveShortSignUp({ open: social !== null, registered: registered.current, abandon: () => void store.abandonSocialSignup() });
    };
  }, [store, social]);

  const emailLabel = invitation ? all.invite.emailLabel : fields.company ? t.companyEmail : t.email;
  const emailHelp = invitation ? all.invite.emailHelp : fields.company ? t.companyEmailHelp : undefined;
  const shown = problem ?? (unavailable ? 'unavailable' : null);
  return (
    <form className="form" method="post" noValidate onSubmit={onSubmit} aria-busy={busy}>
      <div role="alert" className={shown ? 'notice notice--error' : undefined}>
        {shown && (shown === 'invalidInvitation' ? all.invite.invalidBody : all.problems[shown])}
        {(shown === 'cannotCreate' || shown === 'conflict') && (
          <span className="notice__links">
            <Link prefetch={false} href={`/${locale}/sign-in`}>{t.signIn}</Link>
            <Link prefetch={false} href={`/${locale}/forgot`}>{t.forgot}</Link>
          </span>
        )}
      </div>
      {social && <p>{t.socialSubtitle}</p>}
      <div className="form__pair">
        {text('first_name', t.firstName, { autoComplete: 'given-name', ...look('user') })}
        {text('last_name', t.lastName, { autoComplete: 'family-name', ...look('user') })}
      </div>
      {text('phone', t.phone, { type: 'tel', autoComplete: 'tel-national', inputMode: 'numeric', pattern: '[0-9]*', dir: 'ltr', hint: values.phone ? undefined : t.phoneHint, onChange: (event: { target: { value: string } }) => set('phone', phoneDigits(event.target.value)), ...look('phone', '+968') })}
      {!invitation && <PhoneLive digits={values.phone} t={t} />}
      {!social && text('email', emailLabel, { type: 'email', autoComplete: 'email', inputMode: 'email', dir: 'ltr', hint: emailHelp, ...look('mail') })}
      {fields.agency && text('agency_name', t.agencyName, { autoComplete: 'organization' })}
      {(fields.company || invitation) && (
        <fieldset className="fieldset">
          <legend>{invitation ? all.invite.companyDetails : t.companyDetails}</legend>
          {fields.company && text('company_name', t.companyName, { autoComplete: 'organization' })}
          <AddressFields values={values} errorText={errorText} required={fields.addressRequired} disabled={off} onChange={set} />
          {text('cr_number', t.crNumber, { inputMode: 'numeric', dir: 'ltr' })}
          {text('licence_number', t.licenceNumber, { dir: 'ltr' })}
        </fieldset>
      )}
      {fields.serviceType && (
        <fieldset
          className="fieldset"
          role="radiogroup"
          aria-invalid={errors.service_type ? true : undefined}
          aria-describedby={errors.service_type ? 'f-service_type-error' : undefined}
        >
          <legend>{t.serviceType}</legend>
          {SERVICE_TYPES.map((type) => (
            <label key={type} className="field field--check">
              <input
                type="radio"
                name="service_type"
                value={type}
                checked={values.service_type === type}
                disabled={off}
                onChange={() => set('service_type', type)}
              />
              <span>{t.serviceTypes[type]}</span>
            </label>
          ))}
          {errors.service_type && (
            <p id="f-service_type-error" className="field__error">
              {all.errors[errors.service_type]}
            </p>
          )}
        </fieldset>
      )}
      {!social &&
        text('password', t.password, {
          type: reveal.password ? 'text' : 'password',
          autoComplete: 'new-password',
          dir: 'ltr',
          onFocus: () => void loadBlocklist().catch(() => {}),
          ...look('lock'),
          trailing: revealButton('password'),
        })}
      {!social && <PasswordLive password={values.password} t={t} />}
      {!social && text('retype', t.retype, { type: reveal.retype ? 'text' : 'password', autoComplete: 'new-password', dir: 'ltr', ...look('lock'), trailing: revealButton('retype') })}
      {!social && <RetypeLive password={values.password} retype={values.retype} t={t} />}
      <div className="field">
        <label className="field--check">
          <input
            id={fieldId('consent')}
            type="checkbox"
            checked={values.consent}
            disabled={off}
            onChange={(event) => set('consent', event.target.checked)}
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? 'f-consent-error' : undefined}
          />
          <span>
            {t.consentBefore}
            <a href={`/${locale}/legal/terms`} target="_blank" rel="noopener noreferrer">
              {t.consentTerms}
            </a>
            {t.consentBetween}
            <a href={`/${locale}/legal/privacy`} target="_blank" rel="noopener noreferrer">
              {t.consentPrivacy}
            </a>
            {t.consentAfter}
          </span>
        </label>
        {errors.consent && (
          <p id="f-consent-error" className="field__error">
            {all.errors.consentRequired}
          </p>
        )}
      </div>
      {business && <p className="hint">{invitation ? all.invite.docsNext : t.docsLater}</p>}
      {locked ? (
        <button type="button" className="button" disabled={busy} onClick={() => void onRetry()}>
          {busy ? t.creating : t.retry}
        </button>
      ) : (
        <button type="submit" className="button" disabled={busy || unavailable || !ready}>
          {busy ? t.creating : invitation ? all.invite.accept : t.create}
          {!busy && <Icon name="arrow" />}
        </button>
      )}
    </form>
  );
}
