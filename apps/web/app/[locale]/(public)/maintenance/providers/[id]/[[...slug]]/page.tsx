import type { Metadata } from 'next';
import { ProfileCover } from '../../../../../../../src/components/public/ProfileCover';
import { notFound, permanentRedirect } from 'next/navigation';
import { EmptyState } from '../../../../../../../src/components/public/EmptyState';
import { locationLine } from '../../../../../../../src/components/public/PropertyCard';
import { RatingStars } from '../../../../../../../src/components/public/RatingStars';
import { ContactActions } from '../../../../../../../src/features/contact/ContactActions';
import { ReviewReporting } from '../../../../../../../src/features/reviews/ReviewReporting';
import { categoryNames } from '../../../../../../../src/features/maintenance/categories';
import { localBusinessJsonLd } from '../../../../../../../src/features/maintenance/json-ld';
import { categoriesLine, providersHref } from '../../../../../../../src/features/maintenance/providers';
import { PROVIDER_REVIEWS_PAGE, readCategories, readProvider, readProviderReviews } from '../../../../../../../src/features/maintenance/read';
import { isCursor } from '../../../../../../../src/features/professionals/directory';
import { JsonLdScript } from '../../../../../../../src/features/professionals/JsonLdScript';
import { MoreReviews } from '../../../../../../../src/features/professionals/MoreLists';
import { NextPageLink } from '../../../../../../../src/features/professionals/NextPageLink';
import { ReviewList } from '../../../../../../../src/features/professionals/ReviewList';
import { canonicalDetailPath, detailSlugRedirect } from '../../../../../../../src/features/professionals/routes';
import { withoutContactDetails } from '../../../../../../../src/features/professionals/text';
import { truncateByCodePoint } from '../../../../../../../src/features/professionals/truncate';
import { ListingMap } from '../../../../../../../src/features/properties/ListingMap';
import { isMediaUrl } from '../../../../../../../src/features/properties/listing';
import { formatCount } from '../../../../../../../src/lib/format';
import { isLocale, type Locale } from '../../../../../../../src/lib/locale';
import { messages } from '../../../../../../../src/lib/messages';
import { mapsBrowserKey, mediaPublicOrigin, publicConfig } from '../../../../../../../src/lib/public-config';
import { PRIVATE_ROBOTS, publicMetadata, siteOrigin } from '../../../../../../../src/lib/seo';

// A maintenance provider's profile (architecture 126.1): public data from the renderer, the same HTML for every
// visitor, kept by the CDN for one HTML TTL (proxy.ts). proxy.ts answers 301 for a wrong or missing slug; this page
// shows the provider or the not-found page (404: unknown, malformed, suspended). Contact details never reach this
// HTML: the renderer gets none, and the page reads none. "Book" (and calling) goes through sign-in. Every API text is
// rendered as text.

type Props = { params: Promise<{ locale: string; id: string; slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const DESCRIPTION_CHARS = 160;
const placeName = (place: { name_en: string; name_ar: string }, locale: Locale) => (locale === 'ar' ? place.name_ar : place.name_en);

/** Category key → name; without the category list the keys stay keys. */
async function namesOf(locale: Locale): Promise<Record<string, string>> {
  try {
    return categoryNames((await readCategories(locale)) ?? [], locale);
  } catch {
    // The names are an extra on this page: the provider still shows (the failure is logged by the renderer client).
    return {};
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const { maintenance: t, header } = messages(locale);
  const read = await readProvider(locale, id);
  if (read.kind !== 'found') return { robots: PRIVATE_ROBOTS };
  const { body: provider } = read;
  const path = canonicalDetailPath('maintenance/providers', locale, provider.id, provider.slug).slice(`/${locale}`.length);
  const bio = provider.bio ? withoutContactDetails(provider.bio).replace(/\s+/g, ' ').trim() : '';
  const fallback = t.providerMeta.replace('{categories}', categoriesLine(provider.categories, await namesOf(locale)));
  const description = bio ? (bio.length <= DESCRIPTION_CHARS ? bio : `${truncateByCodePoint(bio, DESCRIPTION_CHARS - 1).trimEnd()}…`) : fallback;
  const logo = provider.logo_url && isMediaUrl(provider.logo_url, mediaPublicOrigin()) ? provider.logo_url : undefined;
  return publicMetadata({ locale, path, title: `${withoutContactDetails(provider.name)} | ${t.title} | ${header.brand}`, description, siteName: header.brand, image: logo });
}

export default async function ProviderPage({ params, searchParams }: Props) {
  const { locale, id, slug = [] } = await params;
  const search = await searchParams;
  const cursorValue = search['reviews_cursor'];
  const cursor = typeof cursorValue === 'string' && isCursor(cursorValue) ? cursorValue : undefined;
  if (!isLocale(locale)) notFound();
  const read = await readProvider(locale, id);
  if (read.kind !== 'found') notFound();
  const { body: provider } = read;
  const redirectTo = detailSlugRedirect({ locale, section: 'maintenance/providers', id: provider.id, slug }, provider.slug);
  // The proxy answers 301; a client-router request lands here (308).
  if (redirectTo) permanentRedirect(redirectTo);
  const [reviews, names] = await Promise.all([readProviderReviews(locale, provider.id, cursor), namesOf(locale)]);
  // The provider was public a moment ago and is not now (suspended meanwhile): never a 200.
  if (reviews.kind !== 'found') notFound();

  const { maintenance: t, professionals: p, cards, listing } = messages(locale);
  const path = canonicalDetailPath('maintenance/providers', locale, provider.id, provider.slug);
  const origin = siteOrigin();
  const media = mediaPublicOrigin();
  const config = publicConfig();
  const mapsKey = mapsBrowserKey();
  const signIn = `/${locale}/sign-in?next=${encodeURIComponent(path)}`;
  const logo = provider.logo_url && isMediaUrl(provider.logo_url, media) ? provider.logo_url : null;
  const name = withoutContactDetails(provider.name);
  // Only the texts the review rows and "load more" need go to the browser.
  const reviewTexts = { reviewDate: p.reviewDate, edited: p.edited, report: p.report, reportReview: p.reportReview, loadMore: p.loadMore, loading: p.loading, loadError: p.loadError, retry: p.retry };

  return (
    <main id="main" className="page profile">
      <JsonLdScript data={localBusinessJsonLd(provider, locale, origin ? new URL(path, origin).href : path, media)} />

      <header className="profile__head">
        <ProfileCover kind="maintenance" id={provider.id} />
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks
          <img className="profile__logo" src={logo} alt={p.logoAlt.replace('{name}', name)} width={96} height={96} decoding="async" />
        ) : null}
        <div>
          <h1 className="profile__name">{name}</h1>
          {provider.categories.length > 0 ? (
            <ul className="profile__categories" aria-label={t.services}>
              {provider.categories.map((key) => (
                <li key={key}>
                  <a href={providersHref(locale, key, {})}>{names[key] ?? key}</a>
                </li>
              ))}
            </ul>
          ) : null}
          {provider.rating_avg !== null && provider.rating_count > 0 ? (
            <p className="profile__rating">
              <RatingStars rating={provider.rating_avg} locale={locale} label={cards.rating} /> <span>{cards.reviews.replace('{count}', formatCount(provider.rating_count, locale))}</span>
            </p>
          ) : null}
        </div>
      </header>

      <section className="listing-actions" aria-labelledby="actions-title">
        <h2 id="actions-title">{t.bookTitle}</h2>
        <ContactActions
          hint={t.bookHint}
          locale={locale}
          config={config}
          target={{ kind: 'provider', id: provider.id }}
          signInHref={signIn}
          texts={{ call: p.call, whatsapp: p.whatsapp, contact: messages(locale).contact }}
          before={
            <li>
              <a className="button" href={signIn}>
                {t.book}
              </a>
            </li>
          }
          primary={{
            kind: 'book',
            label: t.book,
            providerId: provider.id,
            categories: provider.categories.map((key) => ({ key, name: names[key] ?? key })),
            texts: messages(locale).providerBooking,
          }}
        />
      </section>

      {provider.bio || provider.about_us ? (
        <section className="profile__section" aria-labelledby="about-title">
          <h2 id="about-title">{provider.bio ? p.about : p.aboutUs}</h2>
          {provider.bio ? <p className="profile__text">{withoutContactDetails(provider.bio)}</p> : null}
          {provider.about_us ? (
            <>
              {provider.bio ? <h3>{p.aboutUs}</h3> : null}
              <p className="profile__text">{withoutContactDetails(provider.about_us)}</p>
            </>
          ) : null}
        </section>
      ) : null}

      <section className="profile__section" aria-labelledby="area-title">
        <h2 id="area-title">{t.serviceArea}</h2>
        {provider.service_area.length > 0 ? (
          <ul className="service-area">
            {provider.service_area.map((wilayat) => (
              <li key={wilayat.id}>{placeName(wilayat, locale)}</li>
            ))}
          </ul>
        ) : (
          <p>{t.serviceAreaNone}</p>
        )}
      </section>

      {provider.address ? (
        <section className="profile__section" aria-labelledby="location-title">
          <h2 id="location-title">{p.location}</h2>
          <p>{locationLine(provider.address, locale)}</p>
          <p className="profile__address">
            <span>{p.address}: </span>
            {withoutContactDetails(provider.address.address_line)}
          </p>
          {mapsKey && provider.location ? <ListingMap apiKey={mapsKey} point={{ lat: provider.location.lat, lng: provider.location.lng }} label={p.map} errorText={listing.mapError} /> : null}
        </section>
      ) : null}

      <section className="profile__section" aria-labelledby="reviews-title">
        <h2 id="reviews-title">{p.reviews}</h2>
        <ReviewReporting locale={locale} config={config} texts={messages(locale).reviewReport}>
          {reviews.body.items.length === 0 ? (
            <EmptyState title={p.reviewsEmptyTitle} body={t.reviewsEmptyBody} headingLevel={3} />
          ) : reviews.body.next_cursor !== null && config.apiBaseUrl ? (
            <MoreReviews
              locale={locale}
              source={{ kind: 'provider', id: provider.id }}
              first={reviews.body.items}
              nextCursor={reviews.body.next_cursor}
              config={{ apiBaseUrl: config.apiBaseUrl, buildId: config.buildId }}
              texts={reviewTexts}
              ratingLabel={cards.rating}
              reportHref={signIn}
              pageSize={PROVIDER_REVIEWS_PAGE}
            />
          ) : (
            <>
              <ReviewList items={reviews.body.items} locale={locale} texts={reviewTexts} ratingLabel={cards.rating} reportHref={signIn} />
              <NextPageLink href={reviews.body.next_cursor !== null ? `${path}?${new URLSearchParams({ reviews_cursor: reviews.body.next_cursor })}` : null} texts={cards} />
            </>
          )}
        </ReviewReporting>
      </section>
    </main>
  );
}
