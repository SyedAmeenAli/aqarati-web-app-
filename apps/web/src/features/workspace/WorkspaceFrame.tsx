'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Badge } from '../../components/public/Badge';
import { useSession } from '../../state/session';
import { brokerGrant } from './business';
import { activeNav, navFor } from './nav';

/**
 * The frame of the business workspace (W6): the destinations of the account's approved roles (src/features/workspace/
 * nav.ts) as a side navigation from 1024 px and as tabs above the page below it, then the page. Rendered inside the
 * workspace guards, so the account is signed in with a workspace. An Aqarati Broker also sees its badge and a link to
 * its public broker page (/brokers/<grant id>).
 */
export function WorkspaceFrame({ children }: { children: ReactNode }) {
  const { state, locale, texts } = useSession();
  const pathname = usePathname() ?? '';
  if (state.status !== 'signedIn') return children;
  const t = texts.workspace;
  const items = navFor(state.me);
  const active = activeNav(items, pathname, locale);
  const broker = brokerGrant(state.me);
  return (
    <div className="workspace wide">
      {items.length > 0 && (
        <nav className="workspace__nav" aria-label={t.navLabel}>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <a href={`/${locale}${item.path}`} aria-current={active === item.id ? 'page' : undefined}>
                  {t.nav[item.id]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="workspace__page">
        {broker && (
          // An Aqarati Broker's own workspace: the badge and its public page (no extra API call).
          <p className="workspace__broker">
            <Badge tone="broker">{texts.cards.aqaratiBroker}</Badge> <a href={`/${locale}/brokers/${broker}`}>{t.brokerPage}</a>
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
