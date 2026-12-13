import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import ar from '../../messages/ar.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { expect } from '../support/test';
import { USER } from '../session/fake-backend';
import { FIRM, PROVIDER } from '../public/servers';

// Shared steps of the bookings, engagements and reviews specs (T324).
export const TEXTS = { en, ar } as const;
export type Locale = keyof typeof TEXTS;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const providerPath = (locale: string) => `/${locale}/maintenance/providers/${PROVIDER.id}/${PROVIDER.slug}`;
export const firmPath = (locale: string) => `/${locale}/professionals/${FIRM.id}/${FIRM.slug}`;

/** Signing in through the fake Firebase can take a few seconds on a busy runner. */
export const SIGN_IN_MS = 15_000;

export async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

export async function signIn(page: Page, locale: Locale) {
  const t = TEXTS[locale].signIn;
  // A click before the form is hydrated would be lost.
  await page.waitForLoadState('networkidle');
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.submit }).click();
}

/** A public page, signed in through the sign-in page that returns to it. */
export async function openSignedIn(page: Page, locale: Locale, path: string) {
  await page.goto(`/${locale}/sign-in?next=${encodeURIComponent(path)}`);
  await signIn(page, locale);
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: SIGN_IN_MS });
}

/** A session page: private and never stored; the guard sends the visitor to sign in, then back. */
export async function openSessionPage(page: Page, locale: Locale, path: string) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  expect(response!.headers()['cache-control']).toMatch(/private.*no-store|no-store.*private/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await signIn(page, locale);
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[?]/g, '\\?')}$`), { timeout: SIGN_IN_MS });
}
