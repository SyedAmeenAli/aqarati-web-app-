'use client';

import { useRef, useState, type FormEvent } from 'react';
import { saveChoice } from '../../components/shell/LocaleSwitch';
import type { Locale } from '../../lib/locale';
import type { Notice } from '../../state/guards';
import { useSession } from '../../state/session';
import { toArabicDigits } from '../onboarding/digits';
import { nameError } from '../onboarding/rules';
import { logOutAll, saveLanguage, saveProfile, type AccountProblem } from './actions';
import { PushControl } from '../push/PushControl';
import { Appearance } from './Appearance';

type NameErrors = { first?: string; last?: string };

/** The names, edited in place: PATCH /me with the fields that changed, then GET /me again. */
function NameEditor({ onClose }: { onClose: (saved: boolean) => void }) {
  const { state, store, texts } = useSession();
  const t = texts.account;
  const me = state.status === 'signedIn' ? state.me.user : null;
  const [first, setFirst] = useState(me?.first_name ?? '');
  const [last, setLast] = useState(me?.last_name ?? '');
  const [errors, setErrors] = useState<NameErrors>({});
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me || !store.api) return null;
  const api = store.api;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !me) return;
    const firstError = nameError(first);
    const lastError = nameError(last);
    const errorText = texts.onboarding.errors;
    setErrors({ first: firstError ? errorText[firstError] : undefined, last: lastError ? errorText[lastError] : undefined });
    if (firstError || lastError) return;
    setBusy(true);
    setProblem(null);
    const result = await saveProfile(api, {
      first_name: first.trim() !== me.first_name ? first : undefined,
      last_name: last.trim() !== me.last_name ? last : undefined,
    });
    if (result.ok) {
      await store.refresh();
      onClose(true);
      return;
    }
    if ('invalid' in result) setErrors({ first: result.invalid.firstName ? texts.onboarding.errors.fieldInvalid : undefined, last: result.invalid.lastName ? texts.onboarding.errors.fieldInvalid : undefined });
    else setProblem(result.problem);
    setBusy(false);
  }

  return (
    <form className="form" method="post" noValidate onSubmit={(event) => void submit(event)} aria-busy={busy}>
      {(['first', 'last'] as const).map((field) => (
        <div className="field" key={field}>
          <label htmlFor={`account-${field}`}>{field === 'first' ? t.firstName : t.lastName}</label>
          <input
            id={`account-${field}`}
            name={field === 'first' ? 'given-name' : 'family-name'}
            autoComplete={field === 'first' ? 'given-name' : 'family-name'}
            maxLength={60}
            value={field === 'first' ? first : last}
            disabled={busy}
            aria-invalid={errors[field] ? true : undefined}
            aria-describedby={errors[field] ? `account-${field}-error` : undefined}
            onChange={(event) => (field === 'first' ? setFirst : setLast)(event.target.value)}
          />
          {errors[field] && (
            <p id={`account-${field}-error`} className="field__error">
              {errors[field]}
            </p>
          )}
        </div>
      ))}
      {problem && (
        <p className="notice notice--error" role="alert">
          {t.problems[problem]}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="button" disabled={busy}>
          {busy ? t.saving : t.save}
        </button>
        <button type="button" className="button button--secondary" disabled={busy} onClick={() => onClose(false)}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}

/** "Log out of all devices": a confirmation, POST /auth/log-out-all, then this tab signs out too. */
function LogOutAll() {
  const { store, texts } = useSession();
  const t = texts.account;
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);

  async function confirm() {
    if (busy || !store.api) return;
    setBusy(true);
    setProblem(null);
    const failed = await logOutAll(store.api);
    if (failed) {
      setProblem(failed);
      setBusy(false);
      return;
    }
    dialog.current?.close();
    await store.signOut('revoked');
  }

  return (
    <>
      <button
        type="button"
        className="button button--secondary"
        onClick={() => {
          setProblem(null);
          dialog.current?.showModal();
        }}
      >
        {t.logOutAll}
      </button>
      <dialog ref={dialog} className="confirm-dialog" role="alertdialog" aria-labelledby="log-out-all-title" aria-describedby="log-out-all-body">
        <h2 id="log-out-all-title">{t.logOutAllTitle}</h2>
        <p id="log-out-all-body">{t.logOutAllBody}</p>
        {problem && (
          <p className="notice notice--error" role="alert">
            {t.problems[problem]}
          </p>
        )}
        <div className="actions">
          <button type="button" className="button" disabled={busy} onClick={() => void confirm()}>
            {t.logOutAll}
          </button>
          <button type="button" className="button button--secondary" disabled={busy} onClick={() => dialog.current?.close()}>
            {t.cancel}
          </button>
        </div>
      </dialog>
    </>
  );
}

/** The language: the page's URL locale and the account's preferred_locale (emails and notifications) together. */
function LanguageSwitch() {
  const { store, locale, texts } = useSession();
  const t = texts.account;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const other: Locale = locale === 'en' ? 'ar' : 'en';

  async function change() {
    if (busy || !store.api) return;
    setBusy(true);
    setProblem(null);
    const failed = await saveLanguage(store.api, other);
    if (failed) {
      setProblem(failed);
      setBusy(false);
      return;
    }
    saveChoice(other);
    // A full page load, as the header's language switch: the page's language comes from the server.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/${other}/account`);
  }

  return (
    <section className="account-section" aria-labelledby="account-language">
      <h2 id="account-language">{t.languageTitle}</h2>
      <p className="hint">{t.languageHint}</p>
      <p>
        <button type="button" className="button button--secondary" lang={other} disabled={busy} onClick={() => void change()}>
          {texts.header.otherLanguage}
        </button>
      </p>
      {problem && (
        <p className="notice notice--error" role="alert">
          {t.problems[problem]}
        </p>
      )}
    </section>
  );
}

/** The account page (W5): profile, language, notifications, roles, sign-out, log out everywhere and deletion. */
export function AccountView({ notice }: { notice: Notice | null }) {
  const { state, store, locale, texts } = useSession();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  if (state.status !== 'signedIn') return null;
  const t = texts.account;
  const { user, roles } = state.me;
  const phone = user.phone ? (locale === 'ar' ? toArabicDigits(user.phone) : user.phone) : null;
  return (
    <section className="wide" aria-labelledby="account-title">
      <h1 id="account-title">{t.title}</h1>
      {notice && (
        <p className="notice" role="status">
          {t.notices[notice]}
        </p>
      )}

      <div className="account-layout">
      <nav className="account-nav" aria-label={t.settingsNav}>
        <a href="#account-profile">{t.navProfile}</a>
        <a href="#account-language">{t.navLanguage}</a>
        <a href="#appearance">{t.navAppearance}</a>
        <a href="#push-title">{t.navNotifications}</a>
        <a href="#account-session">{t.navSecurity}</a>
      </nav>
      <div className="account-main">
      <section className="account-section" aria-labelledby="account-profile">
        <h2 id="account-profile">{t.profileTitle}</h2>
        <dl className="details">
          <dt>{t.name}</dt>
          <dd className="account-name">
            {user.first_name} {user.last_name}
          </dd>
          <dt>{t.email}</dt>
          <dd>
            <bdi dir="ltr">{user.email}</bdi>
          </dd>
          <dt>{t.phone}</dt>
          <dd>
            {phone ? <bdi dir="ltr">{phone}</bdi> : t.phoneNotSet}{' '}
            <a href={`/${locale}/account/phone`}>{t.phoneChange}</a>
          </dd>
        </dl>
        {editing ? (
          <NameEditor
            onClose={(done) => {
              setEditing(false);
              setSaved(done);
            }}
          />
        ) : (
          <button
            type="button"
            className="button button--secondary"
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
          >
            {t.editName}
          </button>
        )}
        <p role="status" className="hint">
          {saved ? t.saved : ''}
        </p>
      </section>

      <LanguageSwitch />
      <Appearance />
      <PushControl />

      <section className="account-section" aria-labelledby="account-roles">
        <h2 id="account-roles">{t.roles}</h2>
        <ul>
          {roles.map((role) => (
            <li key={role}>{t.roleNames[role]}</li>
          ))}
        </ul>
        <p>
          <a href={`/${locale}/notifications#preferences`}>{t.notificationsLink}</a>
        </p>
      </section>

      <section className="account-section" aria-labelledby="account-session">
        <h2 id="account-session">{t.sessionTitle}</h2>
        <div className="actions">
          <button type="button" className="button button--secondary" onClick={() => void store.signOut()}>
            {texts.session.signOut}
          </button>
          <LogOutAll />
        </div>
        <p>
          <a className="danger-link" href={`/${locale}/account/delete`}>
            {t.deleteAccount}
          </a>
        </p>
      </section>
      </div>
      </div>
    </section>
  );
}
