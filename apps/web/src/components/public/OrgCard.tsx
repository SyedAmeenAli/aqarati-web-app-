import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { formatCount } from '../../lib/format';
import { representativePhoto } from '../../lib/representative';
import { Icon } from '../shell/Icon';
import { Badge } from './Badge';
import { RatingStars } from './RatingStars';

export interface OrgCardItem {
  id: string;
  name: string;
  href: string;
  logoUrl: string | null;
  /** A short line under the name: the kind of business, or the place. */
  line: string;
  rating: number | null;
  reviewCount: number;
  verified: boolean;
  /** Optional: 'aqarati_broker' shows the Aqarati Broker badge in place of Verified. Without it, Verified as before. */
  badge?: 'aqarati_broker';
  /** The kind of representative cover photograph behind the logo (construction, broker, maintenance, ...). */
  coverKind?: string;
}

/** Brokers and maintenance providers are people and trades: their card carries identity only, no stock building photograph. */
const IDENTITY_ONLY = new Set(['broker', 'maintenance']);

/** A company, broker or provider in a directory grid, named by its name. No contact details. */
export function OrgCard({ item, locale, texts }: { item: OrgCardItem; locale: Locale; texts: Messages['cards'] }) {
  const nameId = `org-${item.id}`;
  const initial = Array.from(item.name.trim())[0] ?? '';
  const identityOnly = IDENTITY_ONLY.has(item.coverKind ?? '');
  return (
    <article className={`org-card org-card--v2${identityOnly ? ' org-card--identity' : ''}`} aria-labelledby={nameId}>
      {identityOnly ? (
        <div className="org-card__band" aria-hidden="true" />
      ) : (
        <div className="org-card__media" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local category photograph, decorative */}
          <img src={representativePhoto(item.coverKind ?? 'building', item.id)} alt="" width={640} height={360} loading="lazy" decoding="async" />
          <span className="org-card__rep">{texts.representativeImage}</span>
        </div>
      )}
      <div className="org-card__main">
        <div className="org-card__id">
          {item.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks
            <img className="org-card__avatar org-card__avatar--logo" src={item.logoUrl} alt="" width={64} height={64} loading="lazy" decoding="async" />
          ) : (
            <span className="org-card__avatar" aria-hidden="true">
              {initial}
            </span>
          )}
          <div className="org-card__who">
            <h3 id={nameId} className="org-card__name">
              <a href={item.href}>{item.name}</a>
            </h3>
            <p className="org-card__line">
              {item.line.split(' · ').map((part) => (
                <span key={part}>{part}</span>
              ))}
            </p>
          </div>
        </div>
        <div className="org-card__foot">
          {item.rating !== null ? (
            <p className="org-card__rating">
              <RatingStars rating={item.rating} locale={locale} label={texts.rating} />{' '}
              <span>{texts.reviews.replace('{count}', formatCount(item.reviewCount, locale))}</span>
            </p>
          ) : null}
          {item.badge === 'aqarati_broker' ? (
            <Badge tone="broker">{texts.aqaratiBroker}</Badge>
          ) : item.verified ? (
            <Badge tone="verified">{texts.verified}</Badge>
          ) : null}
          <span className="org-card__go" aria-hidden="true">
            <Icon name="arrow" />
          </span>
        </div>
      </div>
    </article>
  );
}
