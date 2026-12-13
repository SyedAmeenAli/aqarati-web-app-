'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { call } from '../../../api/client';
import { ApiError } from '../../../api/errors';
import { useSession } from '../../../state/session';
import { businessKeys, Chip, FilterChips, PagedTable, placeName } from '../parts';
import { isDeveloper, keepsProject, PROJECT_FILTERS, projectReason, projectStage, projectTone, type ProjectFilter } from './model';

/**
 * My projects (W6, development companies only, as the app): GET /me/projects in every review state, newest first,
 * state chips in the URL (filtered in the browser), a change in review shown beside the live state. A construction
 * firm or any other account sees that projects are not for it, and nothing is read.
 */
export function ProjectsView({ filter }: { filter: ProjectFilter }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.workspace.projects;
  const common = texts.workspace.common;
  const developer = state.status === 'signedIn' && isDeveloper(state.me);
  const query = useInfiniteQuery({
    queryKey: [...businessKeys.myProjects, filter],
    queryFn: ({ pageParam }) => call(store.api!.GET('/me/projects', { params: { query: { limit: filter === 'all' ? 25 : 100, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: developer && store.api !== null,
  });
  if (state.status !== 'signedIn') return null;
  if (!developer) {
    return (
      <section aria-labelledby="projects-title">
        <h1 id="projects-title">{t.title}</h1>
        <p>{t.developersOnly}</p>
      </section>
    );
  }
  const notApproved = query.error instanceof ApiError && query.error.code === 'ROLE_NOT_APPROVED';
  const items = (query.data?.pages.flatMap((page) => page.items) ?? []).filter((project) => keepsProject(filter, project));
  const reasons = texts.documents.reasons;
  const rows = items.map((project) => {
    const stage = projectStage(project);
    // The reviewer's reason of a refused project or one that needs changes, as My listings; unknown codes say nothing.
    const code = projectReason(project);
    const reason = code && Object.hasOwn(reasons, code) ? texts.documents.reason.replace('{reason}', reasons[code as keyof typeof reasons]) : null;
    return {
      id: project.id,
      href: `/${locale}/workspace/projects/${project.id}`,
      title: project.name,
      cells: [
        texts.listing.types[project.property_type as keyof typeof texts.listing.types] ?? '',
        [project.location_names.area, project.location_names.wilayat].filter((place) => place !== null).map((place) => placeName(place, locale)).join(locale === 'ar' ? '، ' : ', '),
        <Fragment key="state">
          <Chip tone={projectTone(stage)}>{texts.workspace.stages[stage]}</Chip>
          {reason && <span className="hint"> {reason}</span>}
        </Fragment>,
        project.pending_change?.state === 'pending' ? <Chip tone="pending">{t.changeInReview}</Chip> : common.none,
      ],
    };
  });
  return (
    <section aria-labelledby="projects-title">
      <h1 id="projects-title">{t.title}</h1>
      <p className="hint">{t.subtitle}</p>
      <p>
        <a className="button" href={`/${locale}/workspace/projects/new`}>
          {t.add}
        </a>
      </p>
      <FilterChips filters={PROJECT_FILTERS} current={filter} base={`/${locale}/workspace/projects`} label={common.filtersLabel} names={t.filters} />
      {notApproved ? (
        <p className="notice notice--error" role="alert">
          {t.roleNotApproved} <a href={`/${locale}/verification`}>{t.verificationLink}</a>
        </p>
      ) : (
        <PagedTable
          query={query}
          texts={{ ...common, emptyTitle: t.emptyTitle, emptyBody: t.emptyBody }}
          filtered={filter !== 'all'}
          caption={t.caption}
          columns={[t.columns.name, t.columns.type, t.columns.place, t.columns.state, t.columns.changes]}
          rows={rows}
        />
      )}
    </section>
  );
}
