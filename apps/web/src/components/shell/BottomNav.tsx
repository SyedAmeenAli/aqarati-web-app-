'use client';

import { usePathname } from 'next/navigation';
import type { Locale } from '../../lib/locale';
import { Icon, type IconName } from './Icon';

export interface BottomNavTexts {
  quickLinks: string;
  home: string;
  explore: string;
  activity: string;
  accountTab: string;
}

/** Phone navigation (< 600 px), as in the app: Home, Explore, Activity, Account. homeHref: the signed-in home. */
export function DashboardNav({ locale, texts, homeHref = `/${locale}` }: { locale: Locale; texts: BottomNavTexts; homeHref?: string }) {
  const pathname = usePathname() ?? '';
  const items: { href: string; label: string; icon: IconName }[] = [
    { href: homeHref, label: texts.home, icon: 'home' },
    { href: `/${locale}/properties`, label: texts.explore, icon: 'explore' },
    { href: `/${locale}/activity`, label: texts.activity, icon: 'activity' },
    { href: `/${locale}/account`, label: texts.accountTab, icon: 'account' },
  ];
  return (
    <nav className="dash-nav" aria-label={texts.quickLinks}>
      {items.map(({ href, label, icon }) => {
        const current = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <a key={href} href={href} aria-current={current ? 'page' : undefined}>
            <Icon name={icon} />
            {label}
          </a>
        );
      })}
    </nav>
  );
}

export function BottomNav({ locale, texts, homeHref = `/${locale}` }: { locale: Locale; texts: BottomNavTexts; homeHref?: string }) {
  const pathname = usePathname() ?? '';
  const items: { href: string; label: string; icon: IconName }[] = [
    { href: homeHref, label: texts.home, icon: 'home' },
    { href: `/${locale}/properties`, label: texts.explore, icon: 'explore' },
    { href: `/${locale}/activity`, label: texts.activity, icon: 'activity' },
    { href: `/${locale}/account`, label: texts.accountTab, icon: 'account' },
  ];
  return (
    <nav className="bottom-nav" aria-label={texts.quickLinks}>
      <ul>
        {items.map(({ href, label, icon }) => {
          const current = href === `/${locale}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <a href={href} aria-current={current ? 'page' : undefined}>
                <Icon name={icon} />
                <span>{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
