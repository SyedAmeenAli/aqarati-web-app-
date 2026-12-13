import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { OrgCardItem } from '../../components/public/OrgCard';
import { isMediaUrl } from '../properties/listing';
import { canonicalDetailPath } from './routes';
import { withoutContactDetails } from './text';
import type { ProfessionalCard, ProjectSummary } from './read';

/** The texts a firm's type line needs. */
export type TypeTexts = Pick<Messages['professionals'], 'typeLines' | 'serviceTypes'>;

export const professionalHref = (card: Pick<ProfessionalCard, 'id' | 'slug'>, locale: Locale) => canonicalDetailPath('professionals', locale, card.id, card.slug);
export const projectHref = (project: Pick<ProjectSummary, 'id' | 'slug'>, locale: Locale) => canonicalDetailPath('projects', locale, project.id, project.slug);

/** The kind of firm, with its service for a designer ("Interior & exterior design · Interior"). */
export function typeLine(card: Pick<ProfessionalCard, 'type' | 'service_type'>, texts: TypeTexts): string {
  const line = texts.typeLines[card.type];
  return card.type === 'interior_exterior' && card.service_type ? `${line} · ${texts.serviceTypes[card.service_type]}` : line;
}

/** A directory entry for OrgCard: the logo only from the media host, the rating only once there is a review. */
export function orgCardItem(card: ProfessionalCard, locale: Locale, texts: TypeTexts, mediaOrigin: string | null): OrgCardItem {
  return {
    id: card.id,
    name: withoutContactDetails(card.name),
    href: professionalHref(card, locale),
    logoUrl: card.logo_url && isMediaUrl(card.logo_url, mediaOrigin) ? card.logo_url : null,
    line: typeLine(card, texts),
    rating: card.rating_count > 0 ? card.rating_avg : null,
    reviewCount: card.rating_count,
    verified: true,
    coverKind: card.type,
  };
}
