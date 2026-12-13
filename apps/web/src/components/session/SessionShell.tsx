import type { ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import { idleSettings } from '../../lib/idle-config';
import { messages } from '../../lib/messages';
import { BrandHeader } from '../BrandHeader';
import { publicConfig } from '../../lib/public-config';
import type { Area } from '../../state/guards';
import { SessionProvider } from '../../state/session';
import { BottomNav, DashboardNav } from '../shell/BottomNav';
import { HeaderBell } from './HeaderBell';
import { SessionGate } from './SessionGate';
import { VerificationRedirect } from './VerificationRedirect';
import { VersionBanner } from './VersionBanner';

/**
 * The frame of the session pages (sign-in, account, workspace): rendered in the browser from the public settings
 * read here on the server. The HTML holds no user data; the account is read by the browser with the ID token. The
 * signed-in areas add the notifications bell and the phone navigation.
 */
export function SessionShell({ locale, area, children }: { locale: Locale; area?: Area; children: ReactNode }) {
  const texts = messages(locale);
  const t = texts.shell;
  return (
    <SessionProvider config={publicConfig()} idle={idleSettings()} locale={locale} texts={texts}>
      <BrandHeader locale={locale}>{area && <HeaderBell />}</BrandHeader>
      <VersionBanner />
      <VerificationRedirect />
      <main id="main" className={area ? 'page page--narrow page--signed-in' : 'page page--auth'}>
        {area ? (
          <>
            {area === 'account' && (
              <DashboardNav
                locale={locale}
                homeHref={`/${locale}/home`}
                texts={{ quickLinks: t.quickLinks, home: t.home, explore: t.explore, activity: t.activity, accountTab: t.accountTab }}
              />
            )}
            <SessionGate area={area}>{children}</SessionGate>
          </>
        ) : (
          <>
            <aside className="auth-aside">
              <p className="auth-aside__title">{texts.landing.title}</p>
              <p className="auth-aside__lead">{texts.landing.lead}</p>
            </aside>
            <div className="auth-card">{children}</div>
          </>
        )}
      </main>
      {area && (
        <BottomNav
          locale={locale}
          homeHref={`/${locale}/home`}
          texts={{ quickLinks: t.quickLinks, home: t.home, explore: t.explore, activity: t.activity, accountTab: t.accountTab }}
        />
      )}
    </SessionProvider>
  );
}
