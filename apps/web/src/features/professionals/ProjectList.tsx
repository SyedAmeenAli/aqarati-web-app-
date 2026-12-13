import type { Ref } from 'react';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { locationLine } from '../../components/public/PropertyCard';
import { representativePhoto } from '../../lib/representative';
import { projectHref } from './cards';
import { withoutContactDetails } from './text';
import type { ProjectSummary } from './read';

/** A firm's approved projects as cards: name, kind of property and place. */
export function ProjectList({ items, locale, types, label, listRef }: { items: readonly ProjectSummary[]; locale: Locale; types: Messages['listing']['types']; label: string; listRef?: Ref<HTMLUListElement> }) {
  return (
    <ul className="card-grid" ref={listRef}>
      {items.map((project) => {
        const nameId = `project-${project.id}`;
        return (
          <li key={project.id}>
            <article className="project-card" aria-labelledby={nameId}>
              <div className="project-card__media">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local representative photograph */}
                <img src={representativePhoto(project.property_type, project.id)} alt="" width={640} height={400} loading="lazy" decoding="async" />
                <span className="property-card__rep">{label}</span>
              </div>
              <h3 id={nameId} className="project-card__name">
                <a href={projectHref(project, locale)}>{withoutContactDetails(project.name)}</a>
              </h3>
              <p className="project-card__line">{types[project.property_type]}</p>
              <p className="project-card__line">{locationLine(project.location_names, locale)}</p>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
