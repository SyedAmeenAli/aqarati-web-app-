import type { Metadata } from 'next';
import { ProfileCover } from '../../../../../../src/components/public/ProfileCover';
import { notFound, permanentRedirect } from 'next/navigation';
import { Badge } from '../../../../../../src/components/public/Badge';
import { EmptyState } from '../../../../../../src/components/public/EmptyState';
import { PropertyCard } from '../../../../../../src/components/public/PropertyCard';
import { ContactActions } from '../../../../../../src/features/contact/ContactActions';
import { realEstateAgentJsonLd } from '../../../../../../src/features/aqarati_broker/brokers';
import { readBroker, readBrokerListings } from '../../../../../../src/features/aqarati_broker/read';
import { SellerReviews } from '../../../../../../src/features/aqarati_broker/SellerReviews';
import { ReviewReporting } from '../../../../../../src/features/reviews/ReviewReporting';
import { isCursor } from '../../../../../../src/features/professionals/directory';
import { JsonLdScript } from '../../../../../../src/features/professionals/JsonLdScript';
import { NextPageLink } from '../../../../../../src/features/professionals/NextPageLink';
import { REVIEWS_PAGE } from '../../../../../../src/features/professionals/read';
import { canonicalDetailPath, detailSlugRedirect } from '../../../../../../src/features/professionals/routes';
import { formatDate, withoutContactDetails } from '../../../../../../src/features/professionals/text';
import { formatCount } from '../../../../../../src/lib/format';
import { isLocale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { publicConfig } from '../../../../../../src/lib/public-config';
import { PRIVATE_ROBOTS, publicMetadata, siteOrigin } from '../../../../../../src/lib/seo';

// An Aqarati Broker's profile (architecture 126.1): public data from the renderer, the same HTML for every visitor,
// kept by the CDN for one HTML TTL (proxy.ts). proxy.ts answers 301 for a wrong or missing slug; this page shows the
// broker or the not-found page (404: unknown, malformed, or a grant that is not approved or is suspended). The first
// page of the broker's listings is server HTML; the seller reviews are read in the browser. Contact details never
// reach this HTML: the renderer gets none, and the page reads none.

type Props = { params: Promise<{ locale: string; id: string; slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const { brokers: t, header } = messages(locale);
  const read = await readBroker(locale, id);
  if (read.kind !== 'found') return { robots: PRIVATE_ROBOTS };
  const { body: broker } = read;
  const path = canonicalDetailPath('brokers', locale, broker.broker_id, broker.slug).slice(`/${locale}`.length);
  return publicMetadata({ locale, path, title: `${withoutContactDetails(broker.display_name)} | ${t.title} | ${header.brand}`, description: t.brokerMeta, siteName: header.brand });
}

export default async function BrokerPage({ params, searchParams }: Props) {
  const { locale, id, slug = [] } = await params;
  const search = await searchParams;
  const cursorValue = search['listings_cursor'];
  const cursor = typeof cursorValue === 'string' && isCursor(cursorValue) ? cursorValue : undefined;
  if (!isLocale(locale)) notFound();
  const read = await readBroker(locale, id);
  if (read.kind !== 'found') notFound();
  const { body: broker } = read;
  const redirectTo = detailSlugRedirect({ locale, section: 'brokers', id: broker.broker_id, slug }, broker.slug);
  // The proxy answers 301; a client-router request lands here (308).
  if (redirectTo) permanentRedirect(redirectTo);
  // An unknown broker gives an empty page (not a 404) here; the broker was read just above.
  const listings = await readBrokerListings(locale, broker.broker_id, cursor);

  const { brokers: t, professionals: p, cards, listing } = messages(locale);
  const path = canonicalDetailPath('brokers', locale, broker.broker_id, broker.slug);
  const origin = siteOrigin();
  const config = publicConfig();
  const signIn = `/${locale}/sign-in?next=${encodeURIComponent(path)}`;
  const items = listings?.page.items ?? [];
  const next = listings?.page.next_cursor ?? null;
  // Only the texts the review rows and "load more" need go to the browser.
  const reviewTexts = {
    reviewDate: p.reviewDate,
    edited: p.edited,
    report: p.report,
    reportReview: p.reportReview,
    loadMore: p.loadMore,
    loading: p.loading,
    loadError: p.loadError,
    retry: p.retry,
    emptyTitle: p.reviewsEmptyTitle,
    emptyBody: t.reviewsEmptyBody,
    error: t.reviewsError,
  };

  return (
    <main id="main" className="page profile">
      <JsonLdScript data={realEstateAgentJsonLd(broker, locale, origin ? new URL(path, origin).href : path)} />

      <header className="profile__head">
        <ProfileCover kind="broker" id={broker.broker_id} />
        <span className="profile__monogram" aria-hidden="true">
          {Array.from(withoutContactDetails(broker.display_name).trim())[0] ?? ''}
        </span>
        <div className="profile__head-text">
          <h1 className="profile__name">{withoutContactDetails(broker.display_name)}</h1>
          <Badge tone="broker">{cards.aqaratiBroker}</Badge>
          <p className="profile__stats">
            <span className="profile__stat">{t.memberSince.replace('{date}', formatDate(broker.member_since, locale))}</span>
            <span className="profile__stat">{t.activeListings.replace('{count}', formatCount(broker.active_listing_count, locale))}</span>
          </p>
        </div>
      </header>

      <section className="listing-actions" aria-labelledby="actions-title">
        <h2 id="actions-title">{t.contactTitle}</h2>
        <ContactActions
          hint={t.contactHint}
          locale={locale}
          config={config}
          target={{ kind: 'broker', id: broker.broker_id }}
          signInHref={signIn}
          texts={{ call: listing.call, whatsapp: listing.whatsapp, contact: messages(locale).contact }}
        />
      </section>

      <section className="profile__section" aria-labelledby="listings-title">
        <h2 id="listings-title">{t.listingsTitle}</h2>
        {items.length === 0 ? (
          <EmptyState title={t.listingsEmptyTitle} body={t.listingsEmptyBody} headingLevel={3} />
        ) : (
          <>
            <ul className="card-grid">
              {items.map((item) => (
                <li key={item.id}>
                  <PropertyCard item={item} locale={locale} texts={cards} />
                </li>
              ))}
            </ul>
            <NextPageLink href={next !== null ? `${path}?${new URLSearchParams({ listings_cursor: next })}` : null} texts={cards} />
          </>
        )}
      </section>

      <section className="profile__section" aria-labelledby="reviews-title">
        <h2 id="reviews-title">{p.reviews}</h2>
        <ReviewReporting locale={locale} config={config} texts={messages(locale).reviewReport}>
          <SellerReviews
            locale={locale}
            grantId={broker.broker_id}
            config={{ apiBaseUrl: config.apiBaseUrl, buildId: config.buildId }}
            texts={reviewTexts}
            ratingLabel={cards.rating}
            reportHref={signIn}
            pageSize={REVIEWS_PAGE}
          />
        </ReviewReporting>
      </section>
    </main>
  );
}
