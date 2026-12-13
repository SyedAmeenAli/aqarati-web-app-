import type { components } from '../../api/generated/openapi';
import { locationLine } from '../../components/public/PropertyCard';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { isMediaUrl } from '../properties/listing';
import { PortfolioGallery, type PortfolioEntry } from './PortfolioGallery';
import { localDigits, withoutContactDetails } from './text';

type PortfolioItem = components['schemas']['PortfolioItem'];

/**
 * A company's approved portfolio (T349): a grid of its work, each opening an accessible photo dialog. Photos are the
 * API's published WebP variants from the media host only; titles and places are text. Nothing when it is empty.
 */
export function PortfolioSection({
  items,
  locale,
  mediaOrigin,
  texts,
  listingTexts,
}: {
  items: readonly PortfolioItem[];
  locale: Locale;
  mediaOrigin: string | null;
  texts: Messages['professionals'];
  listingTexts: Messages['listing'];
}) {
  const entries: PortfolioEntry[] = items.map((item) => ({
    id: item.id,
    title: withoutContactDetails(item.title),
    caption: [item.location_names ? locationLine(item.location_names, locale) : null, item.year !== null ? localDigits(String(item.year), locale) : null]
      .filter((part): part is string => Boolean(part))
      .join(' · '),
    photos: [...item.photos]
      .sort((a, b) => a.sort_order - b.sort_order)
      .filter((photo) => isMediaUrl(photo.url, mediaOrigin))
      .map(({ id, url, width, height }) => ({ id, url, width, height })),
  }));
  if (entries.length === 0) return null;
  return (
    <section className="profile__section" aria-labelledby="portfolio-title">
      <h2 id="portfolio-title">{texts.portfolio}</h2>
      <PortfolioGallery
        entries={entries}
        locale={locale}
        texts={{ open: texts.openPortfolio, close: texts.closeGallery, photo: listingTexts.photo, previous: listingTexts.previousPhoto, next: listingTexts.nextPhoto }}
      />
    </section>
  );
}
