import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Icon } from '../../../src/components/shell/Icon';
import { PropertyCard } from '../../../src/components/public/PropertyCard';
import { HeroSearch } from '../../../src/features/home/HeroSearch';
import { readLocations } from '../../../src/features/professionals/read';
import { latestListings } from '../../../src/features/properties/latest';
import { isLocale, type Locale } from '../../../src/lib/locale';
import { messages } from '../../../src/lib/messages';
import { publicMetadata } from '../../../src/lib/seo';

type Props = { params: Promise<{ locale: string }> };

const MARKETS = ['residential', 'commercial', 'land', 'farm'] as const;
type Market = (typeof MARKETS)[number];
/** Each market opens a real filter of the property search (category or property type). */
const MARKET_QUERY: Record<Market, string> = {
  residential: 'category=residential',
  commercial: 'category=commercial',
  land: 'property_type=land',
  farm: 'property_type=farmhouse',
};
const MARKET_ICONS: Record<Market, string> = { residential: 'home', commercial: 'listings', land: 'explore', farm: 'sun' };
/** The app's own photographs, one per market (see docs/readiness/ASSET_SOURCE_MANIFEST.md). */
const MARKET_PHOTOS: Record<Market, string> = { residential: 'villa-sunset', commercial: 'commercial', land: 'plot', farm: 'farm' };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { meta, header } = messages(locale);
  return publicMetadata({ locale, path: '', title: meta.title, description: meta.description, siteName: header.brand });
}

function Services({ locale }: { locale: Locale }) {
  const t = messages(locale).landing;
  const services = [
    { href: `/${locale}/development`, title: t.development, line: t.developmentLine, icon: 'development', key: 'development' },
    { href: `/${locale}/maintenance`, title: t.maintenance, line: t.maintenanceLine, icon: 'wrench', key: 'maintenance' },
    { href: `/${locale}/brokers`, title: t.broker, line: t.brokerLine, icon: 'agent', key: 'broker' },
    { href: `/${locale}/loan-calculator`, title: t.loan, line: t.loanLine, icon: 'chart', key: 'loan' },
  ];
  return (
    <section className="landing-section" id="services" aria-labelledby="services-title">
      <h2 id="services-title">{t.servicesTitle}</h2>
      <ul className="tiles tiles--services">
        {services.map(({ href, title, line, icon, key }) => (
          <li key={href}>
            <a className={`tile tile--service tile--svc-${key}`} href={href}>
              <span className="tile__badge">
                <Icon name={icon} />
              </span>
              <span className="tile__text">
                <span className="tile__title">{title}</span>
                <span className="tile__line">{line}</span>
              </span>
              <Icon name="arrow" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Landing page: hero with search, market cards, newest listings with the loan calculator, and the services. */
export default async function LandingPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { landing: t, cards, results, listing, shell } = messages(locale);
  const tree = await readLocations(locale);
  // Null when the renderer is not configured: the section is left out. A failure shows the error page.
  const latest = await latestListings(locale);
  const lines: Record<Market, string> = { residential: t.residentialLine, commercial: t.commercialLine, land: t.landLine, farm: t.farmLine };
  const facts = [
    { icon: 'verified', title: t.factListings, line: t.factListingsLine },
    { icon: 'agent', title: t.factPros, line: t.factProsLine },
    { icon: 'development', title: t.factDev, line: t.factDevLine },
    { icon: 'wrench', title: t.factMaint, line: t.factMaintLine },
    { icon: 'globe', title: t.factLang, line: t.factLangLine },
  ];
  return (
    <main id="main" className="page landing hp">
      <div className="landing-intro" data-testid="landing-intro">
        <section className="hp-hero" aria-labelledby="hero-title">
          {/* eslint-disable-next-line @next/next/no-img-element -- local brand photo; next/image adds an inline style the CSP blocks */}
          <img className="hp-hero__photo" src="/brand/home/hero-villa.webp" alt="" width={1376} height={702} fetchPriority="high" decoding="async" />
          <div className="hp-hero__fade" aria-hidden="true" />
          <div className="hp-wrap hp-hero__inner">
            <p className="hp-eyebrow">{t.eyebrow}</p>
            <h1 id="hero-title">{t.title}</h1>
            <p className="hp-hero__lead">{t.lead}</p>
            <HeroSearch
              locale={locale}
              places={(tree?.governorates ?? []).map((item) => ({ id: item.id, label: locale === 'ar' ? item.name_ar : item.name_en }))}
              links={[
                { href: `/${locale}/professionals?type=development`, label: shell.developments },
                { href: `/${locale}/brokers`, label: shell.professionals },
                { href: `/${locale}/maintenance`, label: shell.maintenance },
              ]}
              popular={MARKETS.map((market) => ({ href: `/${locale}/properties?${MARKET_QUERY[market]}`, label: t[market] }))}
              popularLabel={t.popular}
              texts={{
                label: t.searchLabel,
                placeholder: t.searchPlaceholder,
                button: t.searchButton,
                purposeLabel: t.searchLabel,
                all: t.searchAll,
                buy: listing.purposes.buy,
                rent: listing.purposes.rent,
                locationLabel: results.governorate,
                anyLocation: t.anyPlace,
                filters: t.filters,
              }}
            />
          </div>
        </section>
        <div className="hp-wrap">
          <ul className="hp-facts" aria-label={t.trust}>
            {facts.map(({ icon, title, line }) => (
              <li key={title}>
                <Icon name={icon} />
                <span>
                  <strong>{title}</strong>
                  <small>{line}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <section className="hp-wrap" aria-labelledby="markets-title">
          <div className="hp-head">
            <h2 id="markets-title">{t.marketsTitle}</h2>
            <a href={`/${locale}/properties`}>
              {t.exploreMarkets}
              <Icon name="arrow" />
            </a>
          </div>
          <ul className="hp-markets">
            {MARKETS.map((market) => (
              <li key={market}>
                <a className="hp-market" href={`/${locale}/properties?${MARKET_QUERY[market]}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local photo */}
                  <img src={`/brand/photos/${MARKET_PHOTOS[market]}.webp`} alt="" width={960} height={489} loading="lazy" decoding="async" />
                  <span className="hp-market__bar">
                    <span className="hp-market__badge">
                      <Icon name={MARKET_ICONS[market]} />
                    </span>
                    <span className="hp-market__text">
                      <span className="hp-market__title">{t[market]}</span>
                      <span className="hp-market__line">{lines[market]}</span>
                    </span>
                    <span className="hp-market__go">
                      <Icon name="arrow" />
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {latest && latest.length > 0 ? (
        <section className="hp-wrap" aria-labelledby="latest-title">
          <div className="hp-head">
            <h2 id="latest-title">{t.latestTitle}</h2>
            <a href={`/${locale}/properties?sort=newest`}>
              {t.seeAll}
              <Icon name="arrow" />
            </a>
          </div>
          <div className="hp-latest">
            <ul className="hp-latest__grid">
              {latest.slice(0, 4).map((item) => (
                <li key={item.id}>
                  <PropertyCard item={item} locale={locale} texts={cards} />
                </li>
              ))}
            </ul>
            <a className="hp-loan" href={`/${locale}/loan-calculator`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local photo */}
              <img src="/brand/home/loan-calc.svg" alt="" width={720} height={480} loading="lazy" decoding="async" />
              <span className="hp-loan__body">
                <span className="hp-loan__badge">
                  <Icon name="calculator" />
                </span>
                <span className="hp-loan__title">{t.loan}</span>
                <span className="hp-loan__line">{t.loanBody}</span>
                <span className="hp-loan__cta">
                  {t.loanCta}
                  <Icon name="arrow" />
                </span>
              </span>
            </a>
          </div>
        </section>
      ) : null}
      <div className="hp-wrap">
        <Services locale={locale} />
      </div>
    </main>
  );
}
