'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { call } from '../../../api/client';
import type { DraftValues } from '../../../platform/drafts';
import { useDraft } from '../../../state/use-draft';
import { useSession } from '../../../state/session';
import { Field } from '../../onboarding/Field';
import { findInPages } from '../business';
import { PinFields, PlaceSelects, Select } from '../FormParts';
import { IntentKeys } from '../intent';
import { businessKeys, LoadError, Loading, useLocations } from '../parts';
import {
  applies,
  canEdit,
  createBody,
  EMPTY_PROJECT,
  isDeveloper,
  NUMBER_FIELDS,
  projectProblemOf,
  projectProblems,
  PROPERTY_TYPES,
  updateBody,
  valuesOf,
  type MyProject,
  type ProjectSendProblem,
  type ProjectValues,
} from './model';

/**
 * A new project or an edit of one (W6): the fields of the app's project form, by property type; every field is
 * material, so the project (or the change) is visible only after review. What is typed is kept as a draft in this
 * browser (src/state/use-draft.ts) until it is sent. The contract has no single GET of one's own project: it is found
 * among GET /me/projects pages. Development companies only, as the list: anyone else is told so and nothing is read.
 */
export function ProjectForm({ id, mapsKey }: { id: string | null; mapsKey: string | null }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.workspace.projects;
  const common = texts.workspace.common;
  const api = store.api;
  const client = useQueryClient();
  const keys = useRef(new IntentKeys());
  const [values, setValues] = useState<ProjectValues | null>(id ? null : EMPTY_PROJECT);
  const [shown, setShown] = useState<Partial<Record<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<ProjectSendProblem | null>(null);
  const tree = useLocations();
  const developer = state.status === 'signedIn' && isDeveloper(state.me);
  const project = useQuery({
    queryKey: businessKeys.myProject(id ?? ''),
    queryFn: () => findInPages((cursor) => call(api!.GET('/me/projects', { params: { query: { limit: 100, ...(cursor ? { cursor } : {}) } } })), id!),
    enabled: id !== null && developer && api !== null,
  });
  const loaded: MyProject | null = project.data ?? null;
  if (id && loaded && values === null) setValues(valuesOf(loaded));

  const uid = state.status === 'signedIn' ? store.uid() : null;
  const draftReady = developer && values !== null && !sent;
  const discardDraft = useDraft(draftReady ? uid : null, id ? `project-edit-${id}` : 'project-new', values ?? EMPTY_PROJECT, (saved: DraftValues) =>
    setValues((current) => ({ ...(current ?? EMPTY_PROJECT), ...Object.fromEntries(Object.entries(saved).filter(([name]) => name in EMPTY_PROJECT).map(([name, value]) => [name, String(value)])) })),
  );

  if (state.status !== 'signedIn') return null;
  const back = (
    <p>
      <a href={`/${locale}/workspace/projects`}>{t.back}</a>
    </p>
  );
  const title = id ? t.editTitle : t.newTitle;
  if (!developer) {
    return (
      <section aria-labelledby="project-title">
        {back}
        <h1 id="project-title">{title}</h1>
        <p>{t.developersOnly}</p>
      </section>
    );
  }
  if (id && project.isPending) return <Loading text={common.loading} />;
  if (id && project.isError) return <LoadError title={common.loadError} retry={common.retry} onRetry={() => void project.refetch()} />;
  if (id && !loaded) {
    return (
      <section aria-labelledby="project-title">
        {back}
        <h1 id="project-title">{t.notAvailable}</h1>
      </section>
    );
  }
  if (!values) return <Loading text={common.loading} />;
  const locked = loaded !== null && !canEdit(loaded);

  if (sent) {
    return (
      <section aria-labelledby="project-title">
        {back}
        <h1 id="project-title">{title}</h1>
        <div role="status">
          <p className="notice">{id ? t.changeSent : t.created}</p>
        </div>
        <p>{t.visibleAfterReview}</p>
      </section>
    );
  }

  const set = (change: Partial<ProjectValues>) => {
    setValues({ ...values, ...change });
    setProblem(null);
  };
  const problemText = (field: string) => {
    const found = shown[field];
    return found ? t.problems[found as keyof typeof t.problems] : undefined;
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !values) return;
    const problems = projectProblems(values);
    setShown(problems);
    if (Object.keys(problems).length > 0) return;
    const update = loaded ? updateBody(loaded, values) : null;
    if (loaded && !update) {
      setProblem({ kind: 'api', message: t.nothingChanged });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      if (loaded) {
        await call(api!.PATCH('/me/projects/{project_id}', { params: { path: { project_id: loaded.id } }, body: update! }));
      } else {
        const key = keys.current.keyFor(JSON.stringify(values));
        await call(api!.POST('/me/projects', { params: { header: { 'Idempotency-Key': key } }, body: createBody(values) }));
        keys.current.settle({ keep: false });
      }
      await discardDraft();
      void client.invalidateQueries({ queryKey: businessKeys.myProjects });
      setSent(true);
    } catch (error) {
      const found = projectProblemOf(error);
      keys.current.settle({ keep: found.kind === 'network' });
      setProblem(found);
      // The list and this project (its key is below the list's) are read again.
      if (found.kind === 'stale' || found.kind === 'notEditable' || found.kind === 'gone') void client.invalidateQueries({ queryKey: businessKeys.myProjects });
    } finally {
      setBusy(false);
    }
  }

  const type = values.property_type;
  const disabled = busy || locked;
  return (
    <section aria-labelledby="project-title">
      {back}
      <h1 id="project-title">{title}</h1>
      <p className="hint">{t.reviewNote}</p>
      {locked && <p className="notice">{t.locked}</p>}
      {problem && (
        <div className="notice notice--error" role="alert">
          <p>{problem.kind === 'api' ? problem.message : t.sendProblems[problem.kind]}</p>
          {problem.kind === 'roleNotApproved' && <a href={`/${locale}/verification`}>{t.verificationLink}</a>}
        </div>
      )}
      <form className="form" noValidate onSubmit={(event) => void submit(event)}>
        <Field name="project.name" label={t.form.name} value={values.name} maxLength={120} disabled={disabled} error={problemText('name')} onChange={(event) => set({ name: event.target.value })} />
        <Select
          name="project.property_type"
          label={t.form.type}
          value={type}
          options={PROPERTY_TYPES.map((option) => ({ id: option, label: texts.listing.types[option as keyof typeof texts.listing.types] ?? option }))}
          empty={t.form.choose}
          error={problemText('property_type')}
          disabled={disabled}
          onChange={(property_type) => set({ property_type })}
        />
        {NUMBER_FIELDS.filter((field) => applies(type, field) !== 'notApplicable').map((field) => (
          <Field
            key={field}
            name={`project.${field}`}
            label={applies(type, field) === 'optional' ? t.form.optional.replace('{label}', t.form[field]) : t.form[field]}
            inputMode="numeric"
            value={values[field]}
            disabled={disabled}
            error={problemText(field)}
            onChange={(event) => set({ [field]: event.target.value })}
          />
        ))}
        <fieldset className="fieldset">
          <legend>{t.form.place}</legend>
          {tree.isError && <p className="notice notice--error">{t.form.placesError}</p>}
          <PlaceSelects
            prefix="project"
            tree={tree.data ?? []}
            locale={locale}
            texts={t.form}
            value={values}
            errors={{ wilayat_id: problemText('wilayat_id') }}
            disabled={disabled || !tree.data}
            onChange={(place) => set(place)}
          />
        </fieldset>
        <fieldset className="fieldset">
          <legend>{t.form.pin}</legend>
          <PinFields prefix="project.location" mapsKey={mapsKey} texts={t.form} lat={values.lat} lng={values.lng} error={problemText('location')} disabled={disabled} onChange={(lat, lng) => set({ lat, lng })} />
        </fieldset>
        <div className="actions">
          <button type="submit" className="button" disabled={disabled}>
            {busy ? common.sending : t.send}
          </button>
        </div>
      </form>
    </section>
  );
}
