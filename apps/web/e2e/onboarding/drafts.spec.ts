import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { USER } from '../session/fake-backend';
import { NEW_PASSWORD, OnboardingBackend } from './fake-onboarding';

// Form drafts in the browser's IndexedDB (aqarati-drafts): field values only, never the password, deleted on
// sign-out. Sign-up drafts belong to the guest owner: a day at most, no email or phone, deleted at any sign-in.
// Synthetic data only.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
type Draft = { key: string; values: Record<string, unknown>; saved_at: number };

/** Every draft record in the browser, or null when the database does not exist. */
function readDrafts(page: Page) {
  return page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((db) => db.name === 'aqarati-drafts')) return null;
    return new Promise<Draft[]>((resolve, reject) => {
      const open = indexedDB.open('aqarati-drafts');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains('drafts')) {
          db.close();
          return resolve([]);
        }
        const all = db.transaction('drafts').objectStore('drafts').getAll();
        all.onsuccess = () => {
          db.close();
          resolve(all.result as Draft[]);
        };
        all.onerror = () => reject(all.error);
      };
    });
  });
}

/** Writes draft records as an earlier visit would have left them. */
function seedDrafts(page: Page, drafts: Draft[]) {
  return page.evaluate(
    (records) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('aqarati-drafts', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('drafts', { keyPath: 'key' });
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('drafts', 'readwrite');
          for (const record of records) tx.objectStore('drafts').put(record);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    drafts,
  );
}

test.beforeEach(async ({ context, baseURL }) => {
  await new OnboardingBackend(new URL(baseURL!).origin).install(context);
});

for (const locale of ['en', 'ar'] as const) {
  const t = {
    en: { first: 'First name', last: 'Last name', phone: 'Mobile number', email: 'Email', agency: 'Agency / brokerage name', password: 'Password', retype: 'Retype password' },
    ar: { first: 'الاسم الأول', last: 'اسم العائلة', phone: 'رقم الجوال', email: 'البريد الإلكتروني', agency: 'اسم الوكالة / شركة الوساطة', password: 'كلمة المرور', retype: 'تأكيد كلمة المرور' },
  }[locale];

  test(`sign-up ${locale}: the draft is saved 1 s after typing, without the password, email or phone, and comes back after a reload`, async ({ page }) => {
    await page.goto(`/${locale}/signup/agent`);
    await expect(page.getByLabel(t.first)).toBeEnabled();
    await page.getByLabel(t.first).fill('Sample');
    await page.getByLabel(t.last).fill('Draft');
    await page.getByLabel(t.phone).fill('9123 4567');
    await page.getByLabel(t.email, { exact: true }).fill('sample.draft@example.test');
    await page.getByLabel(t.agency).fill('Sample Homes');
    await page.getByLabel(t.password, { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel(t.retype).fill(NEW_PASSWORD);
    await page.getByRole('checkbox').check();

    await expect.poll(() => readDrafts(page), { timeout: 5000 }).toEqual([
      {
        key: 'guest:signup:agent',
        values: { first_name: 'Sample', last_name: 'Draft', agency_name: 'Sample Homes' },
        saved_at: expect.any(Number),
      },
    ]);
    const raw = JSON.stringify(await readDrafts(page));
    expect(raw).not.toContain(NEW_PASSWORD);
    expect(raw).not.toContain('example.test');
    expect(raw).not.toContain('9123');

    await page.reload();
    await expect(page.getByLabel(t.first)).toHaveValue('Sample');
    await expect(page.getByLabel(t.agency)).toHaveValue('Sample Homes');
    await expect(page.getByLabel(t.email, { exact: true })).toHaveValue('');
    await expect(page.getByLabel(t.phone)).toHaveValue('');
    await expect(page.getByLabel(t.password, { exact: true })).toHaveValue('');
    await expect(page.getByLabel(t.retype)).toHaveValue('');
    await expect(page.getByRole('checkbox')).not.toBeChecked();
  });
}

test('drafts past their time are gone on the next open (a user draft after 7 days, a guest draft after a day)', async ({ page }) => {
  await page.goto('/en/signup');
  const now = Date.now();
  await seedDrafts(page, [
    { key: 'guest:signup:construction', values: { first_name: 'Old' }, saved_at: now - 25 * HOUR },
    { key: 'guest:signup:agent', values: { first_name: 'Recent' }, saved_at: now - HOUR },
    { key: 'uid-other:listing:new', values: { title: 'Old' }, saved_at: now - 8 * DAY },
    { key: 'uid-other:listing:edit', values: { title: 'Recent' }, saved_at: now - 6 * DAY },
  ]);
  await page.goto('/en/signup/construction');
  await expect(page.getByLabel('First name')).toBeEnabled();
  await expect.poll(async () => (await readDrafts(page))?.map((draft) => draft.key).sort()).toEqual(['guest:signup:agent', 'uid-other:listing:edit']);
  await expect(page.getByLabel('First name')).toHaveValue('');
});

test('a stored national_id or password field is never put back into a form', async ({ page }) => {
  await page.goto('/en/signup');
  await seedDrafts(page, [
    { key: 'guest:signup:agent', values: { first_name: 'Sample', national_id: '12345678', password: NEW_PASSWORD, retype: NEW_PASSWORD, email: 'sample.other@example.test' }, saved_at: Date.now() },
  ]);
  await page.goto('/en/signup/agent');
  await expect(page.getByLabel('First name')).toHaveValue('Sample');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Retype password')).toHaveValue('');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
});

test('the invitation form keeps no draft', async ({ page }) => {
  await page.goto('/en/invite/SampleInvitationToken_0123456789abcdefghijk');
  await expect(page.getByLabel('First name')).toBeEnabled();
  await page.getByLabel('First name').fill('Sample');
  await page.waitForTimeout(1500);
  expect((await readDrafts(page)) ?? []).toEqual([]);
});

test('sign-in deletes the guest drafts; sign-out deletes the drafts of that user', async ({ page }) => {
  await page.goto('/en/sign-in');
  await seedDrafts(page, [
    { key: `${USER.uid}:listing:new`, values: { title: 'Sample villa' }, saved_at: Date.now() },
    { key: 'guest:signup:agent', values: { first_name: 'Sample' }, saved_at: Date.now() },
  ]);
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password', { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/en\/account$/);
  await expect.poll(async () => (await readDrafts(page))?.map((draft) => draft.key)).toEqual([`${USER.uid}:listing:new`]);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/sign-in/);
  await expect.poll(() => readDrafts(page)).toBeNull();
});
