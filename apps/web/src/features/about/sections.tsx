import type { ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import { messages, type Messages } from '../../lib/messages';
import { aboutPath, legalPath } from './about-redirects';
import agentArt from './illustrations/audience-agent.svg';
import buyerArt from './illustrations/audience-buyer.svg';
import constructionArt from './illustrations/audience-construction.svg';
import designArt from './illustrations/audience-design.svg';
import developerArt from './illustrations/audience-developer.svg';
import ownerArt from './illustrations/audience-owner.svg';
import brokerArt from './illustrations/broker-coordination.svg';
import { EXAMPLE_TRANSACTION_OMR, FEE_PERCENT } from './pages';

// The building blocks of the About pages: server-rendered, no browser JavaScript, text from messages/*.json
// (aboutUs), the web app's tokens and the .about-* classes of about.css. The old site's photos and app screens are
// left out until their rights are cleared; its unDraw illustrations (cleared) are kept.

type AboutTexts = Messages['aboutUs'];
type S = AboutTexts['sections'];
type P = { locale: Locale };

export const aboutTexts = (locale: Locale) => messages(locale).aboutUs;
/** "{rate}" in the fee texts. */
export const withRate = (text: string) => text.replaceAll('{rate}', String(FEE_PERCENT));
const two = (n: number) => String(n).padStart(2, '0');
/** Amounts as the old site wrote them: Latin digits in both languages. */
const amountText = (locale: Locale) => new Intl.NumberFormat(locale === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB').format;

/** Where "Open Aqarati" and the other app buttons go: the web app itself. */
export const appHome = (locale: Locale) => `/${locale}`;

export function Hero({ overline, title, lead, children }: { overline?: string; title: ReactNode; lead?: string; children?: ReactNode }) {
  return (
    <header className="about-hero">
      {overline ? <p className="about-overline">{overline}</p> : null}
      <h1>{title}</h1>
      {lead ? <p className="about-lead">{lead}</p> : null}
      {children ? <div className="about-actions">{children}</div> : null}
    </header>
  );
}

export function Action({ href, children, quiet = false }: { href: string; children: ReactNode; quiet?: boolean }) {
  return (
    <a className={quiet ? 'about-action about-action--quiet' : 'about-action'} href={href}>
      {children}
    </a>
  );
}

export function Section({
  id,
  title,
  overline,
  lead,
  alt = false,
  children,
}: {
  id: string;
  title: ReactNode;
  overline?: string;
  lead?: string;
  alt?: boolean;
  children?: ReactNode;
}) {
  return (
    <section id={id} className={alt ? 'about-section about-section--alt' : 'about-section'} aria-labelledby={`${id}-title`}>
      {overline ? <p className="about-overline">{overline}</p> : null}
      <h2 id={`${id}-title`}>{title}</h2>
      {lead ? <p className="about-lead">{lead}</p> : null}
      {children}
    </section>
  );
}

/** Title and text cards, numbered 01, 02, ... when `numbered`. */
export function Cards({ items, numbered = false }: { items: readonly { t: string; d: string }[]; numbered?: boolean }) {
  return (
    <ul className="about-cards">
      {items.map((item, index) => (
        <li key={index} className="about-card">
          {numbered ? (
            <span className="about-number" aria-hidden="true">
              {two(index + 1)}
            </span>
          ) : null}
          <h3>{item.t}</h3>
          <p>{item.d}</p>
        </li>
      ))}
    </ul>
  );
}

export function Ticks({ items }: { items: readonly string[] }) {
  return (
    <ul className="about-ticks">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

/** A connected sequence of steps. */
export function Steps({ steps, label }: { steps: readonly { t: string; d?: string }[]; label?: string }) {
  return (
    <ol className="about-steps" aria-label={label}>
      {steps.map((step, index) => (
        <li key={index}>
          <span className="about-number" aria-hidden="true">
            {two(index + 1)}
          </span>
          <b>{step.t}</b>
          {step.d ? <p>{step.d}</p> : null}
        </li>
      ))}
    </ol>
  );
}

/** A numbered list of short lines. */
export function NumberedList({ items }: { items: readonly string[] }) {
  return (
    <ol className="about-numbered">
      {items.map((item, index) => (
        <li key={index}>
          <span className="about-number" aria-hidden="true">
            {two(index + 1)}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

function Art({ image }: { image: { src: string; width: number; height: number } }) {
  // eslint-disable-next-line @next/next/no-img-element -- a static SVG; next/image adds an inline style the CSP blocks
  return <img className="about-art" src={image.src} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" />;
}

/* ---------- home sections ---------- */

export function Trust({ s }: { s: S['trust'] }) {
  return (
    <Section id="trust" title={s.h} lead={s.p}>
      <Cards items={s.items} />
      <p className="about-note">{s.note}</p>
    </Section>
  );
}

export function WhatIs({ s }: { s: S['what'] }) {
  return (
    <Section id="what" overline={s.overline} title={s.h}>
      <p className="about-statement">{s.statement}</p>
      <Cards items={s.items} />
    </Section>
  );
}

const AUDIENCES = [
  { page: '/for-buyers', art: buyerArt },
  { page: '/for-property-owners', art: ownerArt },
  { page: '/for-agents', art: agentArt },
  { page: '/for-developers', art: developerArt },
  { page: '/for-construction', art: constructionArt },
  { page: '/for-design', art: designArt },
] as const;

export function Audiences({ locale }: P) {
  const t = aboutTexts(locale);
  const s = t.sections.audiences;
  return (
    <section className="about-section about-section--alt" id="audiences" aria-labelledby="audiences-title">
      <h2 id="audiences-title">
        {s.h1}
        <br />
        {s.h2}
      </h2>
      <ul className="about-cards about-cards--wide">
        {s.items.map((item, index) => {
          const { page, art } = AUDIENCES[index]!;
          return (
            <li key={page} className="about-card about-audience">
              <Art image={art} />
              <span className="about-number" aria-hidden="true">
                {two(index + 1)}
              </span>
              <h3>
                <a href={aboutPath(locale, page)}>{item.title}</a>
              </h3>
              <p className="about-strong">{item.line}</p>
              <p>{item.desc}</p>
              <span className="about-more" aria-hidden="true">
                {t.learnMore}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function HowSteps({ s }: { s: S['how'] }) {
  return (
    <Section id="how" title={s.h} lead={s.p}>
      <Steps steps={s.steps} />
    </Section>
  );
}

export function SelfManaged({ s }: { s: S['broker']['self'] }) {
  return (
    <div className="about-panel">
      <h3>{s.t}</h3>
      <p>{s.p}</p>
      <Ticks items={s.lines} />
    </div>
  );
}

/** Aqarati Broker for buyers and owners, the caveat, and doing it yourself. */
export function Broker({ locale, link = true, art = true }: P & { link?: boolean; art?: boolean }) {
  const b = aboutTexts(locale).sections.broker;
  return (
    <Section id="broker" alt overline={b.overline} title={b.h} lead={b.p}>
      <div className={art ? 'about-split' : undefined}>
        <div>
          {[b.buyers, b.owners].map((group, index) => (
            <div key={index} className="about-group">
              <h3>{group.t}</h3>
              <Ticks items={group.lines} />
            </div>
          ))}
          <p className="about-caveat">{b.caveat}</p>
          {link ? (
            <p>
              <Action quiet href={aboutPath(locale, '/aqarati-broker')}>
                {b.cta}
              </Action>
            </p>
          ) : null}
        </div>
        {art ? <Art image={brokerArt} /> : null}
      </div>
      <SelfManaged s={b.self} />
    </Section>
  );
}

export function BrokerArt() {
  return <Art image={brokerArt} />;
}

function FeeCard({ locale }: P) {
  const t = aboutTexts(locale);
  const f = t.sections.fee;
  const amount = amountText(locale);
  return (
    <div className="about-fee">
      <span className="about-tag">{t.example}</span>
      <dl>
        <div>
          <dt>{f.tx}</dt>
          <dd>
            <bdi>OMR {amount(EXAMPLE_TRANSACTION_OMR)}</bdi>
          </dd>
        </div>
        <div>
          <dt>{f.feeLabel}</dt>
          <dd>
            <bdi>{FEE_PERCENT}%</bdi>
          </dd>
        </div>
        <div className="about-fee__result">
          <dt>{f.result}</dt>
          <dd>
            <bdi>OMR {amount((EXAMPLE_TRANSACTION_OMR * FEE_PERCENT) / 100)}</bdi>
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** The fee texts and card; `title` replaces the section heading (the Aqarati Broker page). */
export function Fee({ locale, title }: P & { title?: string }) {
  const f = aboutTexts(locale).sections.fee;
  return (
    <Section id="fee" overline={title ? undefined : f.overline} title={title ?? f.h}>
      <div className="about-split">
        <div>
          <p className="about-lead">{withRate(f.p)}</p>
          <p className="about-note">{f.notAll}</p>
          <p>
            <a href={legalPath(locale, 'terms')}>{f.terms}</a>
          </p>
        </div>
        <FeeCard locale={locale} />
      </div>
    </Section>
  );
}

export function Layers({ s }: { s: S['verification'] }) {
  return <Cards items={s.layers} numbered />;
}

/** Submit, review, decision, and the privacy note. */
export function Process({ s }: { s: S['verification'] }) {
  return (
    <>
      <Steps steps={s.process} />
      <div className="about-panel">
        <h3>{s.privacyH}</h3>
        <p>{s.privacyP}</p>
      </div>
    </>
  );
}

/** Verification: the three layers (and on the About home the process and the privacy note), then the link. */
export function Verification({ locale, process = false, alt = false }: P & { process?: boolean; alt?: boolean }) {
  const s = aboutTexts(locale).sections.verification;
  return (
    <Section id="verification" alt={alt} overline={s.overline} title={s.h} lead={s.p}>
      <Layers s={s} />
      {process ? <Process s={s} /> : null}
      <p>
        <Action quiet href={aboutPath(locale, '/verification')}>
          {s.cta}
        </Action>
      </p>
    </Section>
  );
}

export function JourneyLine({ s }: { s: S['journey'] }) {
  return (
    <ol className="about-journey" aria-label={s.h}>
      {s.stops.map((stop, index) => (
        <li key={index}>{stop}</li>
      ))}
    </ol>
  );
}

export function Journey({ s }: { s: S['journey'] }) {
  return (
    <Section id="journey" alt title={s.h} lead={s.p}>
      <JourneyLine s={s} />
      <h3>{s.landH}</h3>
      <NumberedList items={s.landItems} />
    </Section>
  );
}

export function AppNote({ s }: { s: S['app'] }) {
  return (
    <Section id="app" title={s.h} lead={s.p}>
      <p className="about-note">{s.note}</p>
    </Section>
  );
}

export function Why({ s }: { s: S['why'] }) {
  return (
    <Section id="why" alt title={s.h}>
      <Cards items={s.pillars} />
      <h3>{s.diffH}</h3>
      <div className="about-versus">
        {[s.before, s.after].map((side, index) => (
          <div key={index} className={index === 0 ? 'about-panel' : 'about-panel about-panel--brand'}>
            <h4>{side.t}</h4>
            <ul>
              {side.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** The founder: name, role and line. The portrait is not cleared yet: a monogram frame, the old site's fallback. */
export function FounderCard({ s }: { s: S['founder'] }) {
  return (
    <article className="about-founder">
      <span className="about-founder__mono" aria-hidden="true">
        {s.name.trim().charAt(0).toUpperCase()}
      </span>
      <div>
        <h3>{s.name}</h3>
        <p className="about-strong">{s.role}</p>
        <p>{s.line}</p>
      </div>
    </article>
  );
}

export function Founder({ s }: { s: S['founder'] }) {
  return (
    <Section id="founder" overline={s.overline} title={s.quote}>
      <FounderCard s={s} />
    </Section>
  );
}

export function FinalCta({ locale }: P) {
  const f = aboutTexts(locale).sections.finalCta;
  return (
    <section className="about-final" aria-labelledby="final-title">
      <h2 id="final-title">{f.h}</h2>
      <p>{f.p}</p>
      <div className="about-actions">
        <Action href={appHome(locale)}>{f.primary}</Action>
        <Action quiet href={aboutPath(locale, '/how-it-works')}>
          {f.secondary}
        </Action>
      </div>
    </section>
  );
}

/** The old site's footer links (Explore, Company, Legal), on every About page; Legal goes to the /legal pages. */
export function AboutLinks({ locale }: P) {
  const n = aboutTexts(locale).nav;
  const columns = [
    {
      id: 'explore',
      title: n.explore,
      links: [
        [aboutPath(locale, '/how-it-works'), n.howItWorks],
        [aboutPath(locale, '/for-buyers'), n.forBuyers],
        [aboutPath(locale, '/for-property-owners'), n.forOwners],
        [aboutPath(locale, '/for-professionals'), n.forProfessionals],
        [aboutPath(locale, '/verification'), n.verification],
        [aboutPath(locale, '/aqarati-broker'), n.aqaratiBroker],
        [aboutPath(locale, '/ecosystem'), n.ecosystem],
      ],
    },
    {
      id: 'company',
      title: n.company,
      links: [
        [aboutPath(locale, '/about'), n.about],
        [aboutPath(locale, '/faq'), n.faq],
        [aboutPath(locale, '/contact'), n.contact],
      ],
    },
    {
      id: 'legal',
      title: n.legal,
      links: [
        [legalPath(locale, 'privacy'), n.privacy],
        [legalPath(locale, 'terms'), n.terms],
      ],
    },
  ] as const;
  return (
    <div className="about-links">
      <p>
        <a href={aboutPath(locale, '')}>
          <bdi>AQARATI</bdi>
        </a>{' '}
        {n.statement}
      </p>
      {columns.map((column) => (
        <nav key={column.id} aria-labelledby={`about-links-${column.id}`}>
          <h2 id={`about-links-${column.id}`}>{column.title}</h2>
          <ul>
            {column.links.map(([href, label]) => (
              <li key={href}>
                <a href={href}>{label}</a>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </div>
  );
}
