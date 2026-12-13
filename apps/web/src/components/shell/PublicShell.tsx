import type { ReactNode } from 'react';
import type { Locale } from '../../lib/locale';
import { messages } from '../../lib/messages';
import { BottomNav } from './BottomNav';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { StorageNotice } from './StorageNotice';

/**
 * The frame of every public page: header, the page (its own <main>), footer, the phone navigation and the
 * first-visit storage notice (public pages only: it never covers a sign-in or sign-up form).
 */
export function PublicShell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = messages(locale).shell;
  return (
    <div className="public-shell">
      <PublicHeader locale={locale} />
      {children}
      <PublicFooter locale={locale} />
      <BottomNav
        locale={locale}
        texts={{ quickLinks: t.quickLinks, home: t.home, explore: t.explore, activity: t.activity, accountTab: t.accountTab }}
      />
      <StorageNotice label={t.storageNoticeLabel} text={t.storageNotice} close={t.close} />
    </div>
  );
}
