import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { plainText } from '../../../../../../src/features/professionals/text';
import { headers } from 'next/headers';
import { notFound, permanentRedirect } from 'next/navigation';
import { Badge } from '../../../../../../src/components/public/Badge';
import { PropertyCard } from '../../../../../../src/components/public/PropertyCard';
import { Icon } from '../../../../../../src/components/shell/Icon';
import { readResults } from '../../../../../../src/features/properties/results';
import { ContactActions } from '../../../../../../src/features/contact/ContactActions';
import { BOOKING_SLOT_ID } from '../../../../../../src/features/contact/booking-slot';
import { ListingBadges } from '../../../../../../src/features/properties/ListingBadges';
import { GonePage } from '../../../../../../src/components/public/GonePage';
import { locationLine } from '../../../../../../src/components/public/PropertyCard';
import { Price } from '../../../../../../src/components/public/Price';
import { readListing, type PropertyDetail } from '../../../../../../src/features/properties/detail';
import { listingJsonLd, serializeJsonLd } from '../../../../../../src/features/properties/json-ld';
import { ListingGallery } from '../../../../../../src/features/properties/ListingGallery';
import { ListingMap } from '../../../../../../src/features/properties/ListingMap';
import {
  canonicalListingPath,
  galleryImages,
  isMediaUrl,
  GONE_HEADER,
  parseGoneHeader,
  similarListingsHref,
  slugRedirect,
} from '../../../../../../src/features/properties/listing';
import { ShareButton } from '../../../../../../src/features/properties/ShareButton';
import { formatCount } from '../../../../../../src/lib/format';
import { isLocale, type Locale } from '../../../../../../src/lib/locale';
import { messages } from '../../../../../../src/lib/messages';
import { mapsBrowserKey, mediaPublicOrigin, publicConfig } from '../../../../../../src/lib/public-config';
import { PRIVATE_ROBOTS, publicMetadata, siteOrigin } from '../../../../../../src/lib/seo';

// Listing detail (architecture 124.1–124.3, 126.1): public data from the renderer, the same HTML for every visitor,
// kept by the CDN for one HTML TTL (proxy.ts). proxy.ts answers 301 for a wrong slug and 410 for an expired listing
// before this page renders; this page shows the listing, the gone page (410) or the not-found page (404). Contact
// details never reach this HTML: the renderer gets none, and the page reads none. Every API text is rendered as text.

type Props = { params: Promise<{ locale: string; id: string; slug?: string[] }> };

const DESCRIPTION_CHARS = 160;
const MONEY = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;

/** The gone state from the proxy, which always sets the header on page requests. */
async function goneState() {
  return parseGoneHeader((await headers()).get(GONE_HEADER));
}

function summary(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= DESCRIPTION_CHARS ? flat : `${flat.slice(0, DESCRIPTION_CHARS - 1).trimEnd()}…`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const t = messages(locale);
  if (await goneState()) return { title: t.cards.goneTitle, robots: PRIVATE_ROBOTS };
  const read = await readListing(locale, id);
  if (read.kind !== 'found') return { robots: PRIVATE_ROBOTS };
  const { detail } = read;
  const path = canonicalListingPath(locale, detail.id, detail.slug).slice(`/${locale}`.length);
  const cover = detail.cover_image_url && isMediaUrl(detail.cover_image_url, mediaPublicOrigin()) ? detail.cover_image_url : undefined;
  return publicMetadata({
    locale,
    path,
    title: `${plainText(detail.title)} | ${t.header.brand}`,
    description: summary(detail.description) || locationLine(detail.location, locale),
    siteName: t.header.brand,
    image: cover,
  });
}

function Facts({ detail, locale }: { detail: PropertyDetail; locale: Locale }) {
  const t = messages(locale).listing;
  const area = (value: number) => t.sqm.replace('{count}', formatCount(value, locale));
  const rows: [string, string][] = [
    [t.propertyType, t.types[detail.property_type]],
    [t.purpose, t.purposes[detail.listing_type]],
    [t.category, t.categories[detail.category]],
    ...(detail.beds !== null ? [[t.bedrooms, formatCount(detail.beds, locale)] as [string, string]] : []),
    ...(detail.baths !== null ? [[t.bathrooms, formatCount(detail.baths, locale)] as [string, string]] : []),
    ...(detail.area_sqm !== null ? [[t.builtUp, area(detail.area_sqm)] as [string, string]] : []),
    ...(detail.land_sqm !== null ? [[t.plot, area(detail.land_sqm)] as [string, string]] : []),
  ];
  const listed = new Date(detail.listed_at);
  return (
    <table className="facts">
      <tbody>
        {rows.map(([name, value]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{value}</td>
          </tr>
        ))}
        {Number.isNaN(listed.getTime()) ? null : (
          <tr>
            <th scope="row">{t.listedOn}</th>
            <td>
              <time dateTime={detail.listed_at}>
                {new Intl.DateTimeFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-OM', { dateStyle: 'long', timeZone: 'Asia/Muscat' }).format(listed)}
              </time>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export default async function ListingPage({ params }: Props) {
  const { locale, id, slug = [] } = await params;
  if (!isLocale(locale)) notFound();
  const gone = await goneState();
  if (gone) return <GonePage locale={locale} similarHref={similarListingsHref(locale, gone)} homeHref={`/${locale}`} />;

  const read = await readListing(locale, id);
  // Gone without the proxy's 410 (a client-router request, or the listing expired a moment ago): never a 200.
  if (read.kind !== 'found') notFound();
  const { detail } = read;
  const redirectTo = slugRedirect({ locale, id: detail.id, slug }, detail.slug);
  // The proxy answers 301; a client-router request lands here (308).
  if (redirectTo) permanentRedirect(redirectTo);

  const { listing: t, cards, contact, booking, calendar } = messages(locale);
  const path = canonicalListingPath(locale, detail.id, detail.slug);
  const origin = siteOrigin();
  const media = mediaPublicOrigin();
  const images = galleryImages(detail.images, media);
  const signIn = `/${locale}/sign-in?next=${encodeURIComponent(path)}`;
  const deal = { buy: t.forSale, rent: t.forRent, invest: t.invest }[detail.listing_type];
  const mapsKey = mapsBrowserKey();
  // Same kind of property, newest first: a failure or no renderer simply leaves the section out.
  const similar = await readResults(locale, { property_type: detail.property_type })
    .then((read) => (read?.page.items ?? []).filter((item) => item.id !== detail.id).slice(0, 4))
    .catch((error: unknown) => {
      console.warn('listing: similar listings not read', error instanceof Error ? error.message : error);
      return [];
    });
  const { shell } = messages(locale);
  const stats: { icon: ReactNode; value: string; label: string }[] = [
    ...(detail.beds !== null ? [{ icon: <Icon name="bed" />, value: formatCount(detail.beds, locale), label: t.bedrooms }] : []),
    ...(detail.baths !== null ? [{ icon: <BathIcon />, value: formatCount(detail.baths, locale), label: t.bathrooms }] : []),
    ...(detail.area_sqm !== null ? [{ icon: <Icon name="area" />, value: t.sqm.replace('{count}', formatCount(detail.area_sqm, locale)), label: t.builtUp }] : []),
    { icon: <Icon name="home" />, value: t.types[detail.property_type], label: t.propertyType },
  ];

  return (
    <main id="main" className="page listing">
      <nav className="listing-crumbs" aria-label={t.crumbs}>
        <a href={`/${locale}`}>{shell.home}</a>
        <span aria-hidden="true">›</span>
        <a href={`/${locale}/properties`}>{shell.properties}</a>
        <span aria-hidden="true">›</span>
        <a href={`/${locale}/properties?property_type=${detail.property_type}`}>{t.types[detail.property_type]}</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{plainText(detail.title)}</span>
      </nav>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger -- JSON-LD from public fields only, escaped so no listing text can end the element (json-ld.ts)
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(listingJsonLd(detail, locale, origin ? new URL(path, origin).href : path, media)) }}
      />

      <div className="listing__media">
        {images.length > 0 ? (
          <ListingGallery
            images={images}
            title={detail.title}
            locale={locale}
            texts={{ photos: t.photos, photo: t.photo, previousPhoto: t.previousPhoto, nextPhoto: t.nextPhoto, galleryHint: t.galleryHint }}
          />
        ) : (
          <div className="gallery gallery--empty">{cards.noPhoto}</div>
        )}
      </div>

      <div className="listing__aside">
        <header className="listing__head">
          <h1 className="listing__title">{plainText(detail.title)}</h1>
          <p className="listing__price">
            <Price amount={detail.price} locale={locale} />
            <span className="listing__deal">{deal}</span>
          </p>
          <p className="listing__place">
            <Icon name="pin" />
            {locationLine(detail.location, locale)}
          </p>
          <ul className="listing-stats">
            {stats.map((stat) => (
              <li key={stat.label}>
                {stat.icon}
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </li>
            ))}
          </ul>
          <ListingBadges detail={detail} texts={{ verified: t.verifiedListing, broker: t.brokerListing, ebroker: t.ebroker, featured: cards.featured }} />
          <p className="listing__tools">
            <ShareButton title={detail.title} texts={{ share: t.share, linkCopied: t.linkCopied, copyFailed: t.copyFailed }} />
            {detail.listing_type === 'buy' && MONEY.test(detail.price) ? (
              <a className="listing__loan" href={`/${locale}/loan-calculator?${new URLSearchParams({ price: detail.price })}`}>
                {t.loan}
              </a>
            ) : null}
          </p>
        </header>

        <section className="listing-actions" aria-labelledby="contact-title">
          <h2 id="contact-title">{t.contactTitle}</h2>
          <ContactActions
            hint={t.contactHint}
            locale={locale}
            config={publicConfig()}
            target={{ kind: 'property', id: detail.id }}
            signInHref={signIn}
            texts={{ call: t.call, whatsapp: t.whatsapp, book: t.book, contact, booking, calendar }}
          />
        </section>

        <section className="listing-seller" aria-labelledby="seller-title">
          <h2 id="seller-title">{t.listedBy}</h2>
          <p className="listing-seller__name">{t.listedVia[detail.listed_via]}</p>
          {detail.listed_via === 'aqarati_broker' ? <Badge tone="broker">{cards.aqaratiBroker}</Badge> : null}
        </section>
      </div>

      {/* Book a viewing opens here, full width, for a signed-in visitor (src/features/viewings/BookViewing.tsx). */}
      <div id={BOOKING_SLOT_ID} className="listing__booking" />

      <div className="listing__body">
        <nav className="listing-tabs" aria-label={t.sections}>
          <a href="#details-title">{t.details}</a>
          <a href="#description-title">{t.description}</a>
          <a href="#location-title">{t.location}</a>
        </nav>
        <section className="listing__section" aria-labelledby="details-title">
          <h2 id="details-title">{t.details}</h2>
          <Facts detail={detail} locale={locale} />
        </section>

        <section className="listing__section" aria-labelledby="description-title">
          <h2 id="description-title">{t.description}</h2>
          <p className="listing__description">{detail.description}</p>
        </section>

        <section className="listing__section" aria-labelledby="location-title">
          <h2 id="location-title">{t.location}</h2>
          <p>{locationLine(detail.location, locale)}</p>
          {mapsKey ? <ListingMap apiKey={mapsKey} point={detail.point} label={t.map} errorText={t.mapError} /> : null}
        </section>
      </div>
      {similar.length > 0 ? (
        <section className="listing-similar" aria-labelledby="similar-title">
          <div className="listing-similar__head">
            <h2 id="similar-title">{t.similar}</h2>
            <a href={`/${locale}/properties?property_type=${detail.property_type}`}>
              {t.viewAll}
              <Icon name="arrow" />
            </a>
          </div>
          <ul className="card-grid listing-similar__grid">
            {similar.map((item) => (
              <li key={item.id}>
                <PropertyCard item={item} locale={locale} texts={cards} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function BathIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5z" />
      <path d="M7 12V6.5A2.5 2.5 0 0 1 9.5 4 2.5 2.5 0 0 1 12 6.5M6.5 19l-1 2M17.5 19l1 2" />
    </svg>
  );
}
