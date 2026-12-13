import type { Locale } from '../../lib/locale';
import { aboutPath, type AboutPage } from './about-redirects';
import { DirectContact } from './DirectContact';
import { CONTACT } from './contact';
import {
  aboutTexts,
  Action,
  AppNote,
  Audiences,
  Broker,
  BrokerArt,
  Cards,
  FinalCta,
  Fee,
  Founder,
  FounderCard,
  Hero,
  HowSteps,
  Journey,
  JourneyLine,
  Layers,
  NumberedList,
  Process,
  Section,
  SelfManaged,
  Steps,
  Ticks,
  Trust,
  Verification,
  WhatIs,
  Why,
  appHome,
  withRate,
} from './sections';

// One view per About page, in the order of the old site's pages (its components/Pages.tsx and app/[lang]/page.tsx).

type P = { locale: Locale };

function Home({ locale }: P) {
  const { sections: s } = aboutTexts(locale);
  return (
    <>
      <Hero
        overline={s.hero.overline}
        title={
          <>
            {s.hero.h1a}
            <br />
            {s.hero.h1b}
          </>
        }
        lead={s.hero.sub}
      >
        <Action href="#audiences">{s.hero.primary}</Action>
        <Action quiet href={aboutPath(locale, '/how-it-works')}>
          {s.hero.secondary}
        </Action>
      </Hero>
      <Trust s={s.trust} />
      <WhatIs s={s.what} />
      <Audiences locale={locale} />
      <HowSteps s={s.how} />
      <Broker locale={locale} />
      <Fee locale={locale} />
      <Verification locale={locale} process />
      <Journey s={s.journey} />
      <AppNote s={s.app} />
      <Why s={s.why} />
      <Founder s={s.founder} />
    </>
  );
}

const ABOUT_IDS = ['purpose', 'approach', 'trust', 'ecosystem', 'oman', 'future'];

function About({ locale }: P) {
  const { pages, sections } = aboutTexts(locale);
  const t = pages.about;
  return (
    <>
      <Hero title={t.h1} lead={t.lead} />
      <div className="about-rows">
        {t.sections.map((row, index) => (
          <div key={index}>
            <Section id={ABOUT_IDS[index]!} title={row.t}>
              <p className="about-lead">{row.p}</p>
            </Section>
            {ABOUT_IDS[index] === 'ecosystem' ? (
              <Section id="founder" title={sections.founder.aboutH}>
                <FounderCard s={sections.founder} />
              </Section>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}

function HowItWorks({ locale }: P) {
  const { pages, sections } = aboutTexts(locale);
  const t = pages.howItWorks;
  return (
    <>
      <Hero title={t.h1} lead={t.lead} />
      <Steps steps={sections.how.steps} />
      <Section id="choose" alt title={t.choose}>
        <SelfManaged s={sections.broker.self} />
      </Section>
      <Broker locale={locale} />
    </>
  );
}

function AudienceView({ locale, page }: P & { page: 'forBuyers' | 'forPropertyOwners' | 'forAgents' | 'forDevelopers' | 'forConstruction' | 'forDesign' }) {
  const { pages, sections } = aboutTexts(locale);
  const t = pages[page];
  return (
    <>
      <Hero overline={t.overline} title={t.h1} lead={t.lead}>
        <Action href={appHome(locale)}>{t.cta}</Action>
        <Action quiet href={aboutPath(locale, '/how-it-works')}>
          {sections.hero.secondary}
        </Action>
      </Hero>
      <Section id="features" title={t.itemsH}>
        <Cards items={t.items} numbered />
      </Section>
      <Section id="app" alt overline={sections.app.h} title={t.appLabel} lead={sections.app.p}>
        <p className="about-note">{sections.app.note}</p>
      </Section>
      {page === 'forPropertyOwners' ? (
        <Section id="custody" title={sections.keyCustody.h} lead={sections.keyCustody.p}>
          <Steps steps={sections.keyCustody.steps} />
        </Section>
      ) : null}
      {page === 'forBuyers' || page === 'forPropertyOwners' ? <Broker locale={locale} /> : null}
      {page !== 'forBuyers' ? <Verification locale={locale} alt /> : null}
    </>
  );
}

const PANEL_PAGES = ['/for-agents', '/for-developers', '/for-construction', '/for-design', '/for-design', '/for-professionals#maintenance'];

function Professionals({ locale }: P) {
  const t = aboutTexts(locale);
  const p = t.pages.forProfessionals;
  return (
    <>
      <Hero overline={p.overline} title={p.h1} lead={p.lead}>
        <Action href={appHome(locale)}>{p.cta}</Action>
      </Hero>
      <ul className="about-cards about-cards--wide" aria-label={p.h1}>
        {p.panels.map((panel, index) => (
          <li key={index} className="about-card">
            <h2 className="about-card__title">
              <a href={aboutPath(locale, PANEL_PAGES[index]!)}>{panel.t}</a>
            </h2>
            <p>{panel.d}</p>
            <span className="about-more" aria-hidden="true">
              {t.learnMore}
            </span>
          </li>
        ))}
      </ul>
      <Section id="maintenance" title={p.maintenanceH}>
        <p className="about-lead">{p.maintenanceP}</p>
      </Section>
      <Section id="journey" alt title={p.journeyH}>
        <NumberedList items={p.journey} />
      </Section>
      <Verification locale={locale} />
    </>
  );
}

function VerificationPage({ locale }: P) {
  const { pages, sections } = aboutTexts(locale);
  const t = pages.verification;
  const v = sections.verification;
  return (
    <>
      <Hero overline={v.overline} title={t.h1} lead={t.lead} />
      <Section id="why" title={t.whyH} lead={t.whyP}>
        <Layers s={v} />
      </Section>
      <Section id="process" alt title={v.process.map((step) => step.t).join(' · ')}>
        <Process s={v} />
      </Section>
      <div className="about-split">
        <Section id="basics" title={t.basicsH}>
          <Ticks items={t.basics} />
          <p className="about-note">{t.basicsNote}</p>
        </Section>
        <Section id="states" title={t.statesH}>
          <Cards items={t.states} />
        </Section>
      </div>
      <Section id="not" alt title={t.notH}>
        <Ticks items={t.not} />
      </Section>
    </>
  );
}

function BrokerPage({ locale }: P) {
  const { pages, sections } = aboutTexts(locale);
  const t = pages.aqaratiBroker;
  const b = sections.broker;
  return (
    <>
      <Hero overline={b.overline} title={t.h1} lead={b.p} />
      <Section id="what" title={t.whatH}>
        <div className="about-split">
          <div>
            <p className="about-lead">{t.whatP}</p>
            <p className="about-caveat">{b.caveat}</p>
          </div>
          <BrokerArt />
        </div>
      </Section>
      <Broker locale={locale} link={false} art={false} />
      <Section id="compare" title={t.compareH}>
        <div className="about-table">
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">{t.colBroker}</th>
                <th scope="col">{t.colSelf}</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((row, index) => (
                <tr key={index}>
                  <th scope="row">{row.topic}</th>
                  <td>{row.broker}</td>
                  <td>{row.self}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Fee locale={locale} title={t.feeH} />
      <Section id="journey" alt title={t.journeyH}>
        <Steps steps={t.journey} />
      </Section>
    </>
  );
}

function Ecosystem({ locale }: P) {
  const { pages, sections } = aboutTexts(locale);
  const t = pages.ecosystem;
  return (
    <>
      <Hero title={t.h1} lead={t.lead} />
      <div className="about-map">
        <p className="about-map__root">{t.mapRoot}</p>
        <ul>
          {t.mapRoles.map((role, index) => (
            <li key={index}>{role}</li>
          ))}
        </ul>
        <p className="about-map__home">{t.mapHome}</p>
      </div>
      <Steps steps={t.flow} />
      <Section id="journey" alt title={sections.journey.h}>
        <JourneyLine s={sections.journey} />
      </Section>
      <Audiences locale={locale} />
    </>
  );
}

function Faq({ locale }: P) {
  const t = aboutTexts(locale).pages.faq;
  const ids = ['general', 'buyers', 'owners', 'professionals', 'verification', 'broker', 'fees', 'privacy'];
  return (
    <>
      <Hero title={t.h1} lead={t.lead} />
      <div className="about-faq">
        <nav aria-label={t.title}>
          <ul>
            {t.categories.map((category, index) => (
              <li key={index}>
                <a href={`#${ids[index]}`}>{category.t}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          {t.categories.map((category, index) => (
            <section key={index} id={ids[index]} aria-labelledby={`${ids[index]}-title`}>
              <h2 id={`${ids[index]}-title`}>{category.t}</h2>
              {category.qs.map((item, i) => (
                <details key={i}>
                  <summary>{withRate(item.q)}</summary>
                  <p>{withRate(item.a)}</p>
                </details>
              ))}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

/** The old site's direct contacts; no form (the old form posted to a delivery service the web app does not have). */
function Contact({ locale }: P) {
  const t = aboutTexts(locale).pages.contact;
  return (
    <>
      <Hero title={t.h1} lead={t.lead} />
      <DirectContact contact={CONTACT} lead={t.direct} />
    </>
  );
}

/** The page's content; the closing call to action is on every page except Contact. */
export function AboutView({ locale, page }: P & { page: AboutPage }) {
  const view = (() => {
    switch (page) {
      case '':
        return <Home locale={locale} />;
      case '/about':
        return <About locale={locale} />;
      case '/how-it-works':
        return <HowItWorks locale={locale} />;
      case '/for-buyers':
        return <AudienceView locale={locale} page="forBuyers" />;
      case '/for-property-owners':
        return <AudienceView locale={locale} page="forPropertyOwners" />;
      case '/for-agents':
        return <AudienceView locale={locale} page="forAgents" />;
      case '/for-developers':
        return <AudienceView locale={locale} page="forDevelopers" />;
      case '/for-construction':
        return <AudienceView locale={locale} page="forConstruction" />;
      case '/for-design':
        return <AudienceView locale={locale} page="forDesign" />;
      case '/for-professionals':
        return <Professionals locale={locale} />;
      case '/verification':
        return <VerificationPage locale={locale} />;
      case '/aqarati-broker':
        return <BrokerPage locale={locale} />;
      case '/ecosystem':
        return <Ecosystem locale={locale} />;
      case '/faq':
        return <Faq locale={locale} />;
      case '/contact':
        return <Contact locale={locale} />;
    }
  })();
  return (
    <>
      {view}
      {page === '/contact' ? null : <FinalCta locale={locale} />}
    </>
  );
}
