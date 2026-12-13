'use client';

import { useQuery } from '@tanstack/react-query';
import { call } from '../../api/client';
import { PropertyCard } from '../../components/public/PropertyCard';
import { Icon } from '../../components/shell/Icon';
import { queryKeys } from '../../state/query';
import { useSession } from '../../state/session';
import { roleTitle } from '../verification/model';
import { approvedBusinessGrants, homeView, SHORTCUT_PATH } from './model';

const LATEST_COUNT = 8;
const QUICK = [
  { path: '/messages', icon: 'chat', title: 'quickMessages', line: 'quickMessagesLine' },
  { path: '/activity', icon: 'activity', title: 'quickActivity', line: 'quickActivityLine' },
  { path: '/notifications', icon: 'bell', title: 'quickNotifications', line: 'quickNotificationsLine' },
  { path: '/account', icon: 'account', title: 'quickAccount', line: 'quickAccountLine' },
] as const;
const SHORTCUT_LOOK = {
  properties: { icon: 'home', photo: 'properties' },
  development: { icon: 'development', photo: 'development' },
  maintenance: { icon: 'wrench', photo: 'maintenance' },
  loanCalculator: { icon: 'chart', photo: 'loan' },
} as const;

/**
 * The signed-in home (W5), zones as the app's: greeting and search, verification banners, the services, the business
 * zone for approved business roles, and the new listings (beside the services on desktops). No sponsored zone.
 */
export function HomeView() {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const publicApi = store.publicApi ?? api;
  const signedIn = state.status === 'signedIn';
  const config = useQuery({
    queryKey: queryKeys.appConfig,
    queryFn: () => call(publicApi!.GET('/app/config', { params: { query: { platform: 'web' } } })),
    enabled: signedIn && publicApi !== null,
  });
  const latest = useQuery({
    queryKey: queryKeys.latestListings,
    queryFn: async () => (await call(api!.GET('/properties', { params: { query: { sort: 'newest', limit: LATEST_COUNT } } }))).items,
    enabled: signedIn && api !== null,
  });
  if (state.status !== 'signedIn') return null;

  const t = texts.home;
  const view = homeView(state.me, config.data?.flags.modules);
  return (
    <div className="home wide">
      <section className="home__intro hp-hero hp-hero--card" aria-labelledby="home-title">
        {/* eslint-disable-next-line @next/next/no-img-element -- local brand photo; next/image adds an inline style the CSP blocks */}
        <img className="hp-hero__photo" src="/brand/home/hero-villa.webp" alt="" width={1376} height={702} fetchPriority="high" decoding="async" />
        <div className="hp-hero__fade" aria-hidden="true" />
        <div className="hp-hero__inner">
          <p className="hp-eyebrow">{t.greeting.replace('{name}', view.firstName)}</p>
          <h1 id="home-title">{texts.onboarding.next.homeTitle}</h1>
          <p className="hp-hero__lead">{t.lead}</p>
          <form className="hp-search" role="search" action={`/${locale}/search`} method="get">
            <label className="visually-hidden" htmlFor="home-search">
              {t.searchLabel}
            </label>
            <input id="home-search" type="search" name="q" placeholder={t.searchLabel} maxLength={100} />
            <button type="submit" className="hp-search__button">
              <Icon name="search" />
              <span className="visually-hidden">{t.searchButton}</span>
            </button>
          </form>
          <ul className="hp-chips">
            <li><a href={`/${locale}/properties?purpose=buy`}>{texts.listing.purposes.buy}</a></li>
            <li><a href={`/${locale}/properties?purpose=rent`}>{texts.listing.purposes.rent}</a></li>
            <li><a href={`/${locale}/properties`}>{texts.shell.properties}</a></li>
            <li><a href={`/${locale}/maintenance`}>{texts.shell.maintenance}</a></li>
          </ul>
        </div>
      </section>

      <section className="home__quick" aria-labelledby="home-quick">
        <h2 id="home-quick" className="visually-hidden">
          {t.dashTitle}
        </h2>
        <ul>
          {QUICK.map(({ path, icon, title, line }) => (
            <li key={path}>
              <a href={`/${locale}${path}`}>
                <span className="home__quick-icon">
                  <Icon name={icon} />
                </span>
                <span className="home__quick-text">
                  <strong>{t[title]}</strong>
                  <span>{t[line]}</span>
                </span>
                <Icon name="arrow" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {view.banners.length > 0 && (
        <section className="home__zone" aria-labelledby="home-verification">
          <h2 id="home-verification">{t.verificationTitle}</h2>
          <ul className="banner-list">
            {view.banners.map((banner) => (
              <li key={banner.grantId} className={`notice${banner.state === 'suspended' || banner.state === 'rejected' ? ' notice--error' : ''}`}>
                <p className="banner-list__role">{roleTitle({ role: banner.role, role_subtype: banner.subtype }, texts.verification.roles)}</p>
                <p>{texts.verification.states[banner.state as keyof typeof texts.verification.states]}</p>
                <a href={`/${locale}/verification`}>{t.verificationLink}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="home__columns">
        <div className="home__column">
          {view.shortcuts.length > 0 && (
          <section className="home__zone" aria-labelledby="home-services">
            <h2 id="home-services">{t.servicesTitle}</h2>
            <ul className="tiles tiles--home">
              {view.shortcuts.map((shortcut) => (
                <li key={shortcut}>
                  <a className={`tile tile--service tile--svc-${SHORTCUT_LOOK[shortcut].photo}`} href={`/${locale}${SHORTCUT_PATH[shortcut]}`}>
                    <span className="tile__badge">
                      <Icon name={SHORTCUT_LOOK[shortcut].icon} />
                    </span>
                    <span className="tile__text">
                      <span className="tile__title">{t.shortcuts[shortcut].title}</span>
                      <span className="tile__line">{t.shortcuts[shortcut].line}</span>
                    </span>
                    <Icon name="arrow" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
          )}

          {view.business && (
            <section className="home__zone" aria-labelledby="home-business">
              <h2 id="home-business">{t.businessTitle}</h2>
              {view.business.workspace && (
                <p>
                  <a className="button" href={`/${locale}/workspace`}>
                    {t.workspace}
                  </a>
                </p>
              )}
              <ul className="role-list">
                {approvedBusinessGrants(state.me).map((grant) => (
                  <li key={grant.id}>
                    <span className="badge badge--approved">{t.approved}</span>{' '}
                    {roleTitle(grant, texts.verification.roles)}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section className="home__zone home__latest" aria-labelledby="home-latest" aria-busy={latest.isPending}>
          <h2 id="home-latest">{t.latestTitle}</h2>
          {latest.isError ? (
            <p className="hint">{t.latestError}</p>
          ) : latest.data && latest.data.length === 0 ? (
            <p className="hint">{t.latestEmpty}</p>
          ) : (
            <ul className="card-grid card-grid--home">
              {latest.data?.map((item) => (
                <li key={item.id}>
                  <PropertyCard item={item} locale={locale} texts={texts.cards} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
