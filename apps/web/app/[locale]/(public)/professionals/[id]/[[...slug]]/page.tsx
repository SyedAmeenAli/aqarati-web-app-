import type { Metadata } from 'next';
import { ProfileCover } from '../../../../../../src/components/public/ProfileCover';
import { notFound, permanentRedirect } from 'next/navigation';
import { EmptyState } from '../../../../../../src/components/public/EmptyState';
import { RatingStars } from '../../../../../../src/components/public/RatingStars';
import { locationLine } from '../../../../../../src/components/public/PropertyCard';
import { JsonLdScript } from '../../../../../../src/features/professionals/JsonLdScript';
import { isCursor } from '../../../../../../src/features/professionals/directory';
import { organizationJsonLd } from '../../../../../../src/features/professionals/json-ld';
import { MoreProjects, MoreReviews } from '../../../../../../src/features/professionals/MoreLists';
import { PortfolioSection } from '../../../../../../src/features/professionals/PortfolioSection';
import { ProjectList } from '../../../../../../src/features/professionals/ProjectList';
import { readProfessional, readProfessionalPortfolio, readProfessionalProjects, readProfessionalReviews, PROJECTS_PAGE, REVIEWS_PAGE } from '../../../../../../src/features/professionals/read';
import { ReviewList } from '../../../../../../src/features/professionals/ReviewList';
import { ContactActions } from '../../../../../../src/features/contact/ContactActions';
import { ReviewReporting } from '../../../../../../src/features/reviews/ReviewReporting';
import { ServicesChips } from '../../../../../../src/features/professionals/ServicesChips';
import { NextPageLink } from '../../../../../../src/features/professionals/NextPageLink';
import { canonicalDetailPath, detailSlugRedirect, profileCursorHref } from '../../../../../../src/features/professionals/routes';
import { truncateByCodePoint } from '../../../../../../src/features/professionals/truncate';
import { localDigits, withoutContactDetails } from '../../../../../../src/features/professionals/text';
import { ListingMap } from '../../../../../../src/features/properties/ListingMap';
import { isMediaUrl } from '../../../../../../src/features/properties/listing';
import { formatCount } from '../../../../../../src/lib/format';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { mapsBrowserKey, mediaPublicOrigin, publicConfig } from '../../../../../../src/lib/public-config';
import { PRIVATE_ROBOTS, publicMetadata, siteOrigin } from '../../../../../../src/lib/seo';

// A firm's profile (architecture 126.1): public data from the renderer, the same HTML for every visitor, kept by the
// CDN for one HTML TTL (proxy.ts). proxy.ts answers 301 for a wrong or missing slug; this page shows the firm or the
// not-found page (404: unknown, malformed, suspended or not approved). Contact details never reach this HTML: the
// renderer gets none, and the page reads none. Every API text is rendered as text.

type Props = { params: Promise<{ locale: string; id: string; slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const cursorOf = (search: Record<string, string | string[] | undefined>, name: string) => {
  const value = search[name];
  return typeof value === 'string' && isCursor(value) ? value : undefined;
};

const DESCRIPTION_CHARS = 160;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const TIME = /^[0-2][0-9]:[0-5][0-9]$/;

/** "from {open} to {close}" with each time kept left-to-right inside right-to-left text. */
function hoursText(template: string, open: string, close: string) {
  const [before = '', rest = ''] = template.split('{open}');
  const [between = '', after = ''] = rest.split('{close}');
  return (
    <>
      {before}
      <bdi dir="ltr">{open}</bdi>
      {between}
      <bdi dir="ltr">{close}</bdi>
      {after}
    </>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const { professionals: t, header } = messages(locale);
  const read = await readProfessional(locale, id);
  if (read.kind !== 'found') return { robots: PRIVATE_ROBOTS };
  const { body: firm } = read;
  const path = canonicalDetailPath('professionals', locale, firm.id, firm.slug).slice(`/${locale}`.length);
  const bio = firm.bio ? withoutContactDetails(firm.bio).replace(/\s+/g, ' ').trim() : '';
  const description = bio ? (bio.length <= DESCRIPTION_CHARS ? bio : `${truncateByCodePoint(bio, DESCRIPTION_CHARS - 1).trimEnd()}…`) : t.firmMeta.replace('{type}', t.typeLines[firm.type]);
  const logo = firm.logo_url && isMediaUrl(firm.logo_url, mediaPublicOrigin()) ? firm.logo_url : undefined;
  return publicMetadata({ locale, path, title: `${withoutContactDetails(firm.name)} | ${header.brand}`, description, siteName: header.brand, image: logo });
}

export default async function ProfessionalPage({ params, searchParams }: Props) {
  const { locale, id, slug = [] } = await params;
  const search = await searchParams;
  const cursors = { projects: cursorOf(search, 'projects_cursor'), reviews: cursorOf(search, 'reviews_cursor') };
  if (!isLocale(locale)) notFound();
  const read = await readProfessional(locale, id);
  if (read.kind !== 'found') notFound();
  const { body: firm } = read;
  const redirectTo = detailSlugRedirect({ locale, section: 'professionals', id: firm.id, slug }, firm.slug);
  // The proxy answers 301; a client-router request lands here (308).
  if (redirectTo) permanentRedirect(redirectTo);
  // The portfolio is read only when the firm has approved items (portfolio_count).
  const [projects, reviews, portfolio] = await Promise.all([
    readProfessionalProjects(locale, firm.id, cursors.projects),
    readProfessionalReviews(locale, firm.id, cursors.reviews),
    (firm.portfolio_count ?? 0) > 0 ? readProfessionalPortfolio(locale, firm.id) : Promise.resolve({ kind: 'found' as const, body: { items: [] } }),
  ]);
  // The firm was public a moment ago and is not now (suspended meanwhile): never a 200.
  if (projects.kind !== 'found' || reviews.kind !== 'found' || portfolio.kind !== 'found') notFound();
  // A cursor the API refused gave the first page: the next-page links do not carry it on.
  const shownCursors = { projects: projects.cursor, reviews: reviews.cursor };

  const { professionals: t, cards, listing } = messages(locale);
  const path = canonicalDetailPath('professionals', locale, firm.id, firm.slug);
  const origin = siteOrigin();
  const media = mediaPublicOrigin();
  const config = publicConfig();
  const mapsKey = mapsBrowserKey();
  const browserConfig = { apiBaseUrl: config.apiBaseUrl, buildId: config.buildId };
  const signIn = `/${locale}/sign-in?next=${encodeURIComponent(path)}`;
  const logo = firm.logo_url && isMediaUrl(firm.logo_url, media) ? firm.logo_url : null;
  const hq = firm.pins.find((pin) => pin.project_id === null);
  const hours = [...(firm.contact_hours?.days ?? [])].filter((day) => TIME.test(day.open) && TIME.test(day.close)).sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day));
  const type = firm.type === 'interior_exterior' && firm.service_type ? `${t.typeLines[firm.type]} · ${t.serviceTypes[firm.service_type]}` : t.typeLines[firm.type];

  return (
    <main id="main" className="page profile">
      <JsonLdScript data={organizationJsonLd(firm, locale, origin ? new URL(path, origin).href : path, media)} />

      <header className="profile__head">
        <ProfileCover kind={firm.type} id={firm.id} />
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks
          <img className="profile__logo" src={logo} alt={t.logoAlt.replace('{name}', withoutContactDetails(firm.name))} width={96} height={96} decoding="async" />
        ) : null}
        <div>
          <h1 className="profile__name">{withoutContactDetails(firm.name)}</h1>
          <p className="profile__type">{type}</p>
          {firm.rating_avg !== null && firm.rating_count > 0 ? (
            <p className="profile__rating">
              <RatingStars rating={firm.rating_avg} locale={locale} label={cards.rating} /> <span>{cards.reviews.replace('{count}', formatCount(firm.rating_count, locale))}</span>
            </p>
          ) : null}
        </div>
      </header>

      <section className="listing-actions" aria-labelledby="actions-title">
        <h2 id="actions-title">{t.actionsTitle}</h2>
        <ContactActions
          hint={t.actionsHint}
          locale={locale}
          config={config}
          target={{ kind: 'professional', id: firm.id }}
          signInHref={signIn}
          texts={{ call: t.call, whatsapp: t.whatsapp, contact: messages(locale).contact }}
          before={
            <li>
              <a className="button" href={signIn}>
                {t.engage}
              </a>
            </li>
          }
          primary={{
            kind: 'engage',
            label: t.engage,
            professionalId: firm.id,
            name: withoutContactDetails(firm.name),
            texts: messages(locale).engagementRequest,
          }}
        />
      </section>

      {firm.bio || firm.about_us ? (
        <section className="profile__section" aria-labelledby="about-title">
          <h2 id="about-title">{firm.bio ? t.about : t.aboutUs}</h2>
          {firm.bio ? <p className="profile__text">{withoutContactDetails(firm.bio)}</p> : null}
          {firm.about_us ? (
            <>
              {firm.bio ? <h3>{t.aboutUs}</h3> : null}
              <p className="profile__text">{withoutContactDetails(firm.about_us)}</p>
            </>
          ) : null}
        </section>
      ) : null}

      <ServicesChips services={firm.services ?? []} locale={locale} title={t.services} />

      <PortfolioSection items={portfolio.body.items} locale={locale} mediaOrigin={media} texts={t} listingTexts={listing} />

      {hours.length > 0 ? (
        <section className="profile__section" aria-labelledby="hours-title">
          <h2 id="hours-title">{t.hours}</h2>
          <table className="facts">
            <tbody>
              {hours.map((day) => (
                <tr key={day.day}>
                  <th scope="row">{t.days[day.day]}</th>
                  <td>{hoursText(t.hoursRange, localDigits(day.open, locale), localDigits(day.close, locale))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {firm.address ? (
        <section className="profile__section" aria-labelledby="location-title">
          <h2 id="location-title">{t.location}</h2>
          <p>{locationLine(firm.address, locale)}</p>
          <p className="profile__address">
            <span>{t.address}: </span>
            {withoutContactDetails(firm.address.address_line)}
          </p>
          {mapsKey && hq ? <ListingMap apiKey={mapsKey} point={{ lat: hq.lat, lng: hq.lng }} label={t.map} errorText={listing.mapError} /> : null}
        </section>
      ) : null}

      <section className="profile__section" aria-labelledby="projects-title">
        <h2 id="projects-title">{t.projects}</h2>
        {projects.body.items.length === 0 ? (
          <EmptyState title={t.projectsEmptyTitle} body={t.projectsEmptyBody} headingLevel={3} />
        ) : projects.body.next_cursor !== null && config.apiBaseUrl ? (
          <MoreProjects locale={locale} firmId={firm.id} first={projects.body.items} nextCursor={projects.body.next_cursor} config={browserConfig} texts={t} types={listing.types} pageSize={PROJECTS_PAGE} />
        ) : (
          <>
            <ProjectList items={projects.body.items} locale={locale} types={listing.types} label={cards.representativeImage} />
            <NextPageLink href={projects.body.next_cursor !== null ? profileCursorHref(path, shownCursors, 'projects', projects.body.next_cursor) : null} texts={cards} />
          </>
        )}
      </section>

      <section className="profile__section" aria-labelledby="reviews-title">
        <h2 id="reviews-title">{t.reviews}</h2>
        <ReviewReporting locale={locale} config={config} texts={messages(locale).reviewReport}>
          {reviews.body.items.length === 0 ? (
            <EmptyState title={t.reviewsEmptyTitle} body={t.reviewsEmptyBody} headingLevel={3} />
          ) : reviews.body.next_cursor !== null && config.apiBaseUrl ? (
            <MoreReviews locale={locale} source={{ kind: 'professional', id: firm.id }} first={reviews.body.items} nextCursor={reviews.body.next_cursor} config={browserConfig} texts={t} ratingLabel={cards.rating} reportHref={signIn} pageSize={REVIEWS_PAGE} />
          ) : (
            <>
              <ReviewList items={reviews.body.items} locale={locale} texts={t} ratingLabel={cards.rating} reportHref={signIn} />
              <NextPageLink href={reviews.body.next_cursor !== null ? profileCursorHref(path, shownCursors, 'reviews', reviews.body.next_cursor) : null} texts={cards} />
            </>
          )}
        </ReviewReporting>
      </section>
    </main>
  );
}
