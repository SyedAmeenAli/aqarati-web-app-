'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { call } from '../../../api/client';
import { ApiError, apiErrorFrom } from '../../../api/errors';
import { useSession } from '../../../state/session';
import { Field } from '../../onboarding/Field';
import { profileOrganization, providerOrganization, stateName } from '../business';
import { PinFields, PlaceSelects } from '../FormParts';
import { IntentKeys } from '../intent';
import { businessKeys, Chip, governorateOf, LoadError, Loading, placeName, useCategories, useLocations, type Governorate } from '../parts';
import {
  aboutProblems,
  aboutUpdate,
  aboutValues,
  DAYS,
  detailsProblems,
  detailsUpdate,
  detailsValues,
  keepsIntentKey,
  logoProblem,
  pinOf,
  pinProblem,
  rebase,
  saveProblemOf,
  sentForReview,
  servicesProblems,
  servicesUpdate,
  verificationTone,
  type Org,
  type OrgUpdate,
  type Pending,
  type Problems,
  type SaveProblem,
} from './model';

type Notice = { section: string; kind: 'saved' | 'review' } | { section: string; kind: 'problem'; problem: SaveProblem };

/**
 * The company profile (W6): GET /organizations/{id} of the account's company. The owner edits it in sections, each
 * one PATCH with the version read: about the company goes live at once; company details, the office pin, the logo
 * and a provider's categories and service area go to review ("Changes go live after review") and the live values
 * stay on show, with the fields under review named (never their values). Others read it only. The categories and
 * service area are those of the provider grant's organisation, which may be another company than the one shown.
 * A section starts again from the saved values after its own save; when the profile changes for any other reason
 * (another section saved, or VERSION_MISMATCH: another device saved first), what the owner typed there is kept on
 * top of the new values.
 */
export function ProfileView({ mapsKey }: { mapsKey: string | null }) {
  const { state, store, config, locale, texts } = useSession();
  const t = texts.workspace.profile;
  const common = texts.workspace.common;
  const client = useQueryClient();
  const company = state.status === 'signedIn' ? profileOrganization(state.me) : null;
  const serviceCompany = state.status === 'signedIn' ? providerOrganization(state.me) : null;
  const separate = serviceCompany !== null && serviceCompany.id !== company?.id;
  const key = businessKeys.organization(company?.id ?? '');
  const serviceKey = businessKeys.organization(serviceCompany?.id ?? '');
  const read = (id: string) => () => call(store.api!.GET('/organizations/{organization_id}', { params: { path: { organization_id: id } } }));
  const org = useQuery({ queryKey: key, queryFn: read(company?.id ?? ''), enabled: company !== null && store.api !== null });
  const serviceOrg = useQuery({ queryKey: serviceKey, queryFn: read(serviceCompany?.id ?? ''), enabled: separate && store.api !== null });
  const tree = useLocations();
  const categories = useCategories(serviceCompany !== null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  // Successful saves per section: only the saved section starts again from the answer; the others keep what was typed.
  const [saves, setSaves] = useState<Record<string, number>>({});

  if (state.status !== 'signedIn') return null;
  if (!company) {
    return (
      <section aria-labelledby="profile-title">
        <h1 id="profile-title">{t.title}</h1>
        <p>{t.noCompany}</p>
      </section>
    );
  }
  if (org.isPending) return <Loading text={common.loading} />;
  if (!org.data) return <LoadError title={common.loadError} retry={common.retry} onRetry={() => void org.refetch()} />;
  const live = org.data;

  /**
   * One section's save on one organisation: the answer replaces it (a 202 holds the live values). Returns the problem,
   * or null once saved, so the logo upload knows whether to keep its Idempotency-Key.
   */
  async function save(section: string, orgKey: readonly unknown[], send: () => Promise<Org | Pending>): Promise<SaveProblem | null> {
    if (busy) return null;
    setBusy(true);
    setNotice(null);
    try {
      const answer = await send();
      client.setQueryData(orgKey, sentForReview(answer) ? answer.organization : answer);
      setNotice({ section, kind: sentForReview(answer) ? 'review' : 'saved' });
      setSaves((counts) => ({ ...counts, [section]: (counts[section] ?? 0) + 1 }));
      return null;
    } catch (error) {
      const problem = saveProblemOf(error);
      setNotice({ section, kind: 'problem', problem });
      if (problem.kind === 'stale' || problem.kind === 'gone') void client.invalidateQueries({ queryKey: orgKey });
      return problem;
    } finally {
      setBusy(false);
    }
  }
  const patchOf = (target: Org, orgKey: readonly unknown[]) => async (section: string, body: OrgUpdate) => {
    await save(section, orgKey, () => call(store.api!.PATCH('/organizations/{organization_id}', { params: { path: { organization_id: target.id } }, body })) as Promise<Org | Pending>);
  };
  const patch = patchOf(live, key);

  const sectionNotice = (section: string) =>
    notice?.section === section ? (
      notice.kind === 'problem' ? (
        <p className="notice notice--error" role="alert">
          {notice.problem.kind === 'api' ? notice.problem.message : t.problems[notice.problem.kind]}
        </p>
      ) : (
        <p className="notice" role="status">
          {notice.kind === 'saved' ? t.saved : t.inReview}
        </p>
      )
    ) : null;

  const pending = live.pending_change?.state === 'pending' ? live.pending_change.fields : [];
  const pendingNames = pending.map((field) => t.fields[field as keyof typeof t.fields]).filter(Boolean);
  const owner = company.owner;
  const edit = { owner, busy, patch, sectionNotice };
  const services = separate ? serviceOrg.data : serviceCompany ? live : undefined;

  return (
    <section className="biz-profile" aria-labelledby="profile-title">
      <h1 id="profile-title">{t.title}</h1>
      <p className="listing-manage__chips">
        <Chip tone={verificationTone(live.verification.state)}>{stateName(t.verification, live.verification.state, common.unknownState)}</Chip>
      </p>
      {pending.length > 0 && (
        <p className="notice">{pendingNames.length > 0 ? t.pendingFields.replace('{fields}', pendingNames.join(locale === 'ar' ? '، ' : ', ')) : t.pendingGeneric}</p>
      )}
      {!owner && <p className="notice">{t.ownerOnly}</p>}
      <LiveValues org={live} tree={tree.data} />
      <LogoSection org={live} owner={owner} onUpload={(form, keyValue) =>
        save('logo', key, async () => {
          const fetch = store.uploadFetch((request) => globalThis.fetch(request), 60_000);
          const request = new Request(`${config.apiBaseUrl}/organizations/${live.id}/logo`, { method: 'POST', body: form, headers: { 'Idempotency-Key': keyValue } });
          if (!fetch || !config.apiBaseUrl) throw new ApiError('network', 0);
          const response = await fetch(request);
          const body: unknown = await response.json().catch(() => undefined);
          if (!response.ok) throw apiErrorFrom(response.status, response.headers, body);
          return body as Pending;
        })
      } notice={sectionNotice('logo')} busy={busy} />
      {owner && (
        <>
          <AboutSection key={`about-${saves.about ?? 0}`} org={live} {...edit} />
          <DetailsSection key={`details-${saves.details ?? 0}`} org={live} tree={tree.data} {...edit} />
          <PinSection key={`pin-${saves.pin ?? 0}`} org={live} mapsKey={mapsKey} {...edit} />
          {!separate && services && <ServicesSection key={`services-${saves.services ?? 0}`} org={services} tree={tree.data} categories={categories.data ?? []} {...edit} />}
        </>
      )}
      {separate && serviceCompany?.owner && services && (
        <ServicesSection key={`services-${saves.services ?? 0}`} org={services} company={services.name} tree={tree.data} categories={categories.data ?? []} {...edit} patch={patchOf(services, serviceKey)} />
      )}
      {separate && !serviceCompany?.owner && serviceOrg.data && <p className="notice">{t.ownerOnly}</p>}
    </section>
  );
}

/**
 * A section's form values. When the organisation is read again without a save of this page (another device saved
 * first), the owner's changes are kept and the other fields take the new values (rebase), against the new version.
 */
function useSectionValues<T>(org: Org, valuesOf: (org: Org) => T) {
  const [values, setValues] = useState(() => valuesOf(org));
  const [base, setBase] = useState(org);
  if (base.version !== org.version) {
    setBase(org);
    setValues(rebase(values, valuesOf(base), valuesOf(org)));
  }
  return [values, setValues] as const;
}

const pinValues = (org: Org) => ({ lat: org.hq_location ? String(org.hq_location.lat) : '', lng: org.hq_location ? String(org.hq_location.lng) : '' });
const servicesValues = (org: Org) => ({ chosen: org.service_categories ?? [], area: org.service_area_wilayat_ids ?? [] });

type Edit = { owner: boolean; busy: boolean; patch: (section: string, body: OrgUpdate) => Promise<void>; sectionNotice: (section: string) => ReactNode };

function useTexts() {
  const { locale, texts } = useSession();
  return { locale, t: texts.workspace.profile, common: texts.workspace.common };
}

/** The live values: what customers see now (a change in review does not show here). */
function LiveValues({ org, tree }: { org: Org; tree: Governorate[] | undefined }) {
  const { locale, t } = useTexts();
  const none = t.notProvided;
  const wilayat = tree?.flatMap((governorate) => governorate.wilayats).find((candidate) => candidate.id === org.address?.wilayat_id);
  const facts: [string, string][] = [
    [t.fields.name, org.name],
    [t.fields.cr_number, org.cr_number ?? none],
    [t.fields.licence_number, org.licence_number ?? none],
    [t.fields.address, [org.address?.address_line, wilayat && placeName(wilayat, locale)].filter(Boolean).join(locale === 'ar' ? '، ' : ', ') || none],
    [t.fields.hq_location, org.hq_location ? `${org.hq_location.lat}, ${org.hq_location.lng}` : none],
    [t.fields.bio, org.bio || none],
  ];
  return (
    <section aria-labelledby="profile-live">
      <h2 id="profile-live">{t.liveTitle}</h2>
      <dl className="listing-manage__facts">
        {facts.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

function LogoSection({ org, owner, onUpload, notice, busy }: { org: Org; owner: boolean; onUpload: (form: FormData, key: string) => Promise<SaveProblem | null>; notice: ReactNode; busy: boolean }) {
  const { t } = useTexts();
  const keys = useRef(new IntentKeys());
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<'type' | 'size' | null>(null);
  // The preview's object URL is let go when another file is picked and when the section closes.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || problem) return;
    const form = new FormData();
    // The file name is never sent: the API discards it anyway.
    form.set('file', file, 'logo');
    const outcome = await onUpload(form, keys.current.keyFor(`${file.name}:${file.size}:${file.lastModified}`));
    // No answer reached the page: sending again is the same upload, with the same key.
    keys.current.settle({ keep: keepsIntentKey(outcome) });
  }
  return (
    <section aria-labelledby="profile-logo">
      <h2 id="profile-logo">{t.logoTitle}</h2>
      {/* eslint-disable-next-line @next/next/no-img-element -- media host or a local preview; next/image adds an inline style the CSP blocks */}
      {org.logo_url ? <img className="biz-profile__logo" src={org.logo_url} alt={t.logoAlt} width={96} height={96} /> : <p className="hint">{t.noLogo}</p>}
      {owner && (
        <form className="form" onSubmit={(event) => void upload(event)}>
          <div className="field">
            <label htmlFor="profile-logo-file">{t.logoPick}</label>
            <input
              id="profile-logo-file"
              type="file"
              accept="image/jpeg,image/png"
              aria-describedby="profile-logo-help"
              onChange={(event) => {
                const picked = event.target.files?.[0] ?? null;
                const found = picked ? logoProblem(picked) : null;
                setFile(picked);
                setProblem(found);
                setPreview(picked && !found ? URL.createObjectURL(picked) : null);
              }}
            />
            <p id="profile-logo-help" className={problem ? 'field__error' : 'hint'}>
              {problem ? t.logoProblems[problem] : t.logoHelp}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the picked file */}
          {preview && !problem && <img className="biz-profile__logo" src={preview} alt={t.logoPreview} width={96} height={96} />}
          {notice}
          <button type="submit" className="button" disabled={!file || problem !== null || busy}>
            {t.logoSend}
          </button>
        </form>
      )}
    </section>
  );
}

function AboutSection({ org, busy, patch, sectionNotice }: { org: Org } & Edit) {
  const { t } = useTexts();
  const [values, setValues] = useSectionValues(org, aboutValues);
  const [shown, setShown] = useState<Problems>({});
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problems = aboutProblems(values);
    setShown(problems);
    const body = aboutUpdate(org, values);
    if (Object.keys(problems).length === 0 && body) void patch('about', body);
  };
  return (
    <section aria-labelledby="profile-about">
      <h2 id="profile-about">{t.aboutTitle}</h2>
      <p className="hint">{t.aboutNote}</p>
      <form className="form" noValidate onSubmit={submit}>
        {(['bio', 'about_us'] as const).map((field) => (
          <div key={field} className="field">
            <label htmlFor={`profile-${field}`}>{t.fields[field]}</label>
            <textarea
              id={`profile-${field}`}
              rows={4}
              maxLength={field === 'bio' ? 2000 : 4000}
              value={values[field]}
              aria-invalid={shown[field] ? true : undefined}
              aria-describedby={shown[field] ? `profile-${field}-error` : undefined}
              onChange={(event) => setValues({ ...values, [field]: event.target.value })}
            />
            {shown[field] && (
              <p id={`profile-${field}-error`} className="field__error">
                {t.problemTexts[shown[field]]}
              </p>
            )}
          </div>
        ))}
        <fieldset className="fieldset">
          <legend>{t.fields.contact_hours}</legend>
          {DAYS.map((day) => {
            const hours = values.hours[day];
            const change = (next: Partial<typeof hours>) => setValues({ ...values, hours: { ...values.hours, [day]: { ...hours, ...next } } });
            const invalid = Boolean(shown[`hours_${day}`]);
            const errorId = `profile-hours-${day}-error`;
            return (
              <div key={day} className="biz-profile__day">
                <label className="field field--check">
                  <input type="checkbox" checked={hours.on} onChange={(event) => change({ on: event.target.checked })} />
                  {t.days[day]}
                </label>
                {hours.on && (
                  <>
                    <label>
                      {t.opens}
                      <input type="time" value={hours.open} aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} onChange={(event) => change({ open: event.target.value })} />
                    </label>
                    <label>
                      {t.closes}
                      <input type="time" value={hours.close} aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} onChange={(event) => change({ close: event.target.value })} />
                    </label>
                  </>
                )}
                {invalid && (
                  <p id={errorId} className="field__error">
                    {t.hoursInvalid}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
        {sectionNotice('about')}
        <button type="submit" className="button" disabled={busy}>
          {t.saveAbout}
        </button>
      </form>
    </section>
  );
}

function DetailsSection({ org, tree, busy, patch, sectionNotice }: { org: Org; tree: Governorate[] | undefined } & Edit) {
  const { locale, t } = useTexts();
  const [values, setValues] = useSectionValues(org, detailsValues);
  const [shown, setShown] = useState<Problems>({});
  const governorate = values.governorate_id || governorateOf(tree, values.wilayat_id);
  const error = (field: string) => (shown[field] ? t.problemTexts[shown[field]] : undefined);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problems = detailsProblems(org, values);
    setShown(problems);
    const body = detailsUpdate(org, values);
    if (Object.keys(problems).length === 0 && body) void patch('details', body);
  };
  return (
    <section aria-labelledby="profile-details">
      <h2 id="profile-details">{t.detailsTitle}</h2>
      <p className="hint">{t.reviewNote}</p>
      <form className="form" noValidate onSubmit={submit}>
        <Field name="profile.name" label={t.fields.name} value={values.name} maxLength={120} error={error('name')} onChange={(event) => setValues({ ...values, name: event.target.value })} />
        <Field name="profile.cr_number" label={t.fields.cr_number} inputMode="numeric" value={values.cr_number} error={error('cr_number')} onChange={(event) => setValues({ ...values, cr_number: event.target.value })} />
        <Field name="profile.licence_number" label={t.fields.licence_number} value={values.licence_number} error={error('licence_number')} onChange={(event) => setValues({ ...values, licence_number: event.target.value })} />
        <fieldset className="fieldset">
          <legend>{t.fields.address}</legend>
          <PlaceSelects
            prefix="profile.address"
            tree={tree ?? []}
            locale={locale}
            texts={t.place}
            value={{ ...values, governorate_id: governorate }}
            errors={{ wilayat_id: error('wilayat_id') }}
            disabled={!tree}
            onChange={(place) => setValues({ ...values, ...place })}
          />
          <Field name="profile.address.address_line" label={t.place.line} value={values.address_line} maxLength={200} error={error('address_line')} onChange={(event) => setValues({ ...values, address_line: event.target.value })} />
        </fieldset>
        {sectionNotice('details')}
        <button type="submit" className="button" disabled={busy}>
          {t.sendForReview}
        </button>
      </form>
    </section>
  );
}

function PinSection({ org, mapsKey, busy, patch, sectionNotice }: { org: Org; mapsKey: string | null } & Edit) {
  const { t } = useTexts();
  const [{ lat, lng }, setPin] = useSectionValues(org, pinValues);
  const [shown, setShown] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = pinProblem(lat, lng);
    setShown(problem);
    if (problem) return;
    const point = pinOf(lat, lng);
    if (org.hq_location && point.lat === org.hq_location.lat && point.lng === org.hq_location.lng) return;
    void patch('pin', { version: org.version, hq_location: point });
  };
  return (
    <section aria-labelledby="profile-pin">
      <h2 id="profile-pin">{t.pinTitle}</h2>
      <p className="hint">{t.reviewNote}</p>
      <form className="form" noValidate onSubmit={submit}>
        <PinFields prefix="profile.hq_location" mapsKey={mapsKey} texts={t.pin} lat={lat} lng={lng} error={shown ? t.problemTexts[shown as keyof typeof t.problemTexts] : undefined} onChange={(nextLat, nextLng) => setPin({ lat: nextLat, lng: nextLng })} />
        {sectionNotice('pin')}
        <button type="submit" className="button" disabled={busy}>
          {t.sendForReview}
        </button>
      </form>
    </section>
  );
}

function ServicesSection({
  org,
  company,
  tree,
  categories,
  busy,
  patch,
  sectionNotice,
}: { org: Org; company?: string; tree: Governorate[] | undefined; categories: { key: string; name_en: string; name_ar: string }[] } & Edit) {
  const { locale, t } = useTexts();
  const [{ chosen, area }, setServices] = useSectionValues(org, servicesValues);
  const setChosen = (next: string[]) => setServices({ chosen: next, area });
  const setArea = (next: string[]) => setServices({ chosen, area: next });
  const [shown, setShown] = useState<Problems>({});
  const toggle = (list: string[], value: string, on: boolean) => (on ? [...list, value] : list.filter((item) => item !== value));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problems = servicesProblems(chosen, area);
    setShown(problems);
    const body = servicesUpdate(org, chosen, area);
    if (Object.keys(problems).length === 0 && body) void patch('services', body);
  };
  return (
    <section aria-labelledby="profile-services">
      <h2 id="profile-services">{t.servicesTitle}</h2>
      {company && <p>{company}</p>}
      <p className="hint">{t.reviewNote}</p>
      <form className="form" noValidate onSubmit={submit}>
        <fieldset className="choice-group" aria-describedby={shown.service_categories ? 'profile-categories-error' : undefined}>
          <legend>{t.fields.service_categories}</legend>
          {categories.map((category) => (
            <label key={category.key} className="field field--check">
              <input type="checkbox" checked={chosen.includes(category.key)} onChange={(event) => setChosen(toggle(chosen, category.key, event.target.checked))} />
              {placeName(category, locale)}
            </label>
          ))}
          {shown.service_categories && (
            <p id="profile-categories-error" className="field__error">
              {t.categoriesProblem}
            </p>
          )}
        </fieldset>
        <fieldset className="choice-group" aria-describedby={shown.service_area_wilayat_ids ? 'profile-area-error' : undefined}>
          <legend>{t.fields.service_area_wilayat_ids}</legend>
          {(tree ?? []).map((governorate) => (
            <details key={governorate.id} open={governorate.wilayats.some((wilayat) => area.includes(wilayat.id))}>
              <summary>{placeName(governorate, locale)}</summary>
              {governorate.wilayats.map((wilayat) => (
                <label key={wilayat.id} className="field field--check">
                  <input type="checkbox" checked={area.includes(wilayat.id)} onChange={(event) => setArea(toggle(area, wilayat.id, event.target.checked))} />
                  {placeName(wilayat, locale)}
                </label>
              ))}
            </details>
          ))}
          {shown.service_area_wilayat_ids && (
            <p id="profile-area-error" className="field__error">
              {t.areaProblem}
            </p>
          )}
        </fieldset>
        {sectionNotice('services')}
        <button type="submit" className="button" disabled={busy}>
          {t.sendForReview}
        </button>
      </form>
    </section>
  );
}
