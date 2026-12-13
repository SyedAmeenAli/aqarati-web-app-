import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { USER } from '../session/fake-backend';
import { DocumentsBackend, FILES, GRANT_ID, apiErrorAnswer, doc } from './fake-documents';

// Documents, verification status, submit and resubmission against the stand-ins for Firebase and the API
// (fake-documents.ts), in English and Arabic, with axe and screenshots. Synthetic files only.

const T = {
  en: {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    title: 'Verification',
    role: 'Real estate agent',
    developer: 'Property development company',
    photo: 'Photo ID',
    licence: 'Agent licence',
    supporting: 'Supporting document',
    cr: 'Commercial registration certificate',
    corporate: 'Corporate registration',
    activity: 'Activity licence',
    developerLicence: 'Developer licence',
    choose: 'Choose file',
    replace: 'Replace file',
    expiry: 'Expiry date',
    retry: 'Retry',
    received: 'Received',
    verified: 'Verified',
    needsUpdate: 'Needs update',
    tooLarge: 'This file is larger than 10 MB.',
    generic: 'Something went wrong.',
    progress: 'Upload progress',
    submit: 'Submit for review',
    resubmit: 'Resubmit',
    waiting: 'We review submissions in the order they arrive. We’ll notify you.',
    incomplete: 'Upload every required document to continue.',
    reasonUnreadable: 'Reason: Document unreadable',
    reasonExpired: 'Reason: Document expired',
    drop: 'Drag a file here, or',
  },
  ar: {
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    signIn: 'تسجيل الدخول',
    title: 'التحقق',
    role: 'وسيط عقاري',
    developer: 'شركة تطوير عقاري',
    photo: 'هوية بصورة',
    licence: 'رخصة وسيط',
    supporting: 'مستند داعم',
    cr: 'شهادة السجل التجاري',
    corporate: 'تسجيل الشركة',
    activity: 'رخصة النشاط',
    developerLicence: 'رخصة مطوّر',
    choose: 'اختيار ملف',
    replace: 'استبدال الملف',
    expiry: 'تاريخ الانتهاء',
    retry: 'إعادة المحاولة',
    received: 'تم الاستلام',
    verified: 'موثّق',
    needsUpdate: 'يحتاج إلى تحديث',
    tooLarge: 'حجم هذا الملف أكبر من ١٠ ميغابايت.',
    generic: 'حدث خطأ ما.',
    progress: 'تقدّم الرفع',
    submit: 'إرسال للمراجعة',
    resubmit: 'إعادة الإرسال',
    waiting: 'نراجع الطلبات بحسب ترتيب وصولها. سنُعلمك.',
    incomplete: 'حمّل جميع المستندات المطلوبة للمتابعة.',
    reasonUnreadable: 'السبب: المستند غير مقروء',
    reasonExpired: 'السبب: المستند منتهي الصلاحية',
    drop: 'اسحب ملفًا إلى هنا، أو',
  },
} as const;

type Locale = keyof typeof T;

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

/** Opens the verification page: the session guard sends the visitor to sign in first, then back. */
async function openSignedIn(page: Page, locale: Locale) {
  const t = T[locale];
  const response = await page.goto(`/${locale}/verification`);
  expect(response?.status()).toBe(200);
  const headers = response!.headers();
  expect(headers['cache-control']).toMatch(/private/);
  expect(headers['cache-control']).toMatch(/no-store/);
  expect(headers['set-cookie']).toBeUndefined();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=%2F${locale}%2Fverification$`));
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/verification$`));
  await expect(page.getByRole('heading', { level: 1, name: t.title })).toBeVisible();
}

const tile = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** Drops a file on a tile's drop zone, as a desktop drag-and-drop does. */
async function dropFile(zone: Locator, file: { name: string; mimeType: string; buffer: Buffer }) {
  const dataTransfer = await zone.evaluateHandle(
    (_, { name, mimeType, base64 }) => {
      const transfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      transfer.items.add(new File([bytes], name, { type: mimeType }));
      return transfer;
    },
    { name: file.name, mimeType: file.mimeType, base64: file.buffer.toString('base64') },
  );
  await zone.dispatchEvent('dragenter', { dataTransfer });
  await zone.dispatchEvent('dragover', { dataTransfer });
  await zone.dispatchEvent('drop', { dataTransfer });
}

for (const locale of ['en', 'ar'] as const) {
  const t = T[locale];

  test.describe(`verification ${locale}`, () => {
    test('draft: drag-and-drop and picker uploads with progress, a too-big file refused, a dropped upload retried alone, then submit', async ({ page, context, baseURL }) => {
      const backend = new DocumentsBackend(new URL(baseURL!).origin);
      await backend.install(context);
      // The photo ID: held to show progress; the licence: the connection drops once, then it works.
      backend.queueUpload('photo_id', 'hold');
      backend.queueUpload('agent_licence', 'drop');
      await openSignedIn(page, locale);

      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
      await expect(page.getByRole('heading', { name: t.role })).toBeVisible();
      for (const name of [t.photo, t.licence, t.supporting]) await expect(tile(page, name).getByLabel(t.choose)).toBeVisible();
      await expect(page.getByRole('button', { name: t.submit })).toBeDisabled();
      await expect(page.getByText(t.incomplete)).toBeVisible();
      expect(await seriousAxe(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`verification-draft-${locale}.png`, { fullPage: true });

      // A 12 MB file: refused on the page, nothing sent.
      await tile(page, t.supporting).getByLabel(t.choose).setInputFiles(FILES.tooBig());
      await expect(tile(page, t.supporting)).toContainText(t.tooLarge);
      expect(backend.uploadsOf()).toHaveLength(0);

      // Drag-and-drop: the progress bar shows while the API has not answered.
      await dropFile(tile(page, t.photo).getByText(t.drop), FILES.png());
      await expect(tile(page, t.photo).getByRole('progressbar', { name: t.progress })).toBeVisible();
      await expect.poll(() => backend.heldCount()).toBe(1);

      // The licence needs its expiry date first; then its upload drops.
      await tile(page, t.licence).getByLabel(t.expiry).fill('2027-06-30');
      await tile(page, t.licence).getByLabel(t.choose).setInputFiles(FILES.pdf());
      await expect(tile(page, t.licence).getByRole('button', { name: t.retry })).toBeVisible();
      await expect(tile(page, t.licence)).toContainText(t.generic);
      // Only that file shows Retry: the photo is still being sent, the other tile is untouched.
      await expect(tile(page, t.photo).getByRole('button', { name: t.retry })).toHaveCount(0);
      await expect(tile(page, t.supporting).getByRole('button', { name: t.retry })).toHaveCount(0);

      backend.release();
      await expect(tile(page, t.photo)).toContainText(t.received);

      await tile(page, t.licence).getByRole('button', { name: t.retry }).click();
      await expect(tile(page, t.licence)).toContainText(t.received);
      const licences = backend.uploadsOf('agent_licence');
      expect(licences).toHaveLength(2);
      // The retry is the same intent: the same Idempotency-Key.
      expect(licences[1]!.headers()['idempotency-key']).toBe(licences[0]!.headers()['idempotency-key']);
      expect(backend.fieldOf(licences[1]!, 'expiry_date')).toBe('2027-06-30');
      expect(backend.fieldOf(licences[1]!, 'grant_id')).toBe(GRANT_ID);

      await tile(page, t.supporting).getByLabel(t.choose).setInputFiles(FILES.jpeg());
      await expect(tile(page, t.supporting)).toContainText(t.received);

      // Every upload: a different key per file, the right headers, never the file name.
      const uploads = backend.uploadsOf();
      expect(uploads).toHaveLength(4);
      expect(new Set(uploads.map((request) => request.headers()['idempotency-key'])).size).toBe(3);
      for (const request of uploads) {
        expect(request.headers()['authorization']).toMatch(/^Bearer /);
        expect(request.headers()['x-client']).toMatch(/^web\//);
        expect(request.postDataBuffer()!.toString('latin1')).not.toMatch(/sample\.(png|pdf|jpg)/);
      }

      await page.getByRole('button', { name: t.submit }).click();
      await expect(page.getByText(t.waiting)).toBeVisible();
      const submits = backend.callsTo('/me/verification/submit');
      expect(submits).toHaveLength(1);
      expect(submits[0]!.postDataJSON()).toEqual({ grant_id: GRANT_ID });
      expect(submits[0]!.headers()['idempotency-key']).toBeTruthy();

      // Nothing about the files is kept in the browser.
      const stored = await page.evaluate(async () => {
        const names = (await indexedDB.databases()).map((db) => db.name);
        return { local: localStorage.length, session: Object.keys(sessionStorage).filter((key) => !key.startsWith('firebase:')), names };
      });
      expect(stored.local).toBe(0);
      expect(stored.session).toEqual([]);
      expect(stored.names).not.toContain('aqarati-documents');
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('two rejected of four: only those two open for re-upload, then resubmit', async ({ page, context, baseURL }) => {
      const backend = new DocumentsBackend(new URL(baseURL!).origin, {
        role: 'professional',
        role_subtype: 'development',
        state: 'resubmission_required',
        next_step: 'resubmit_documents',
        reason: { code: 'DOC_UNREADABLE', message: 'Document unreadable' },
      });
      backend.documents = [
        doc('corporate_registration', 'approved'),
        doc('cr_certificate', 'rejected', { rejection_reason_code: 'EXPIRED', expiry_date: '2026-10-01' }),
        doc('activity_licence', 'approved'),
        doc('developer_licence', 'rejected', { rejection_reason_code: 'DOC_UNREADABLE', expiry_date: '2027-03-01' }),
      ];
      await backend.install(context);
      await openSignedIn(page, locale);

      await expect(page.getByRole('heading', { name: t.developer })).toBeVisible();
      for (const name of [t.corporate, t.activity]) {
        await expect(tile(page, name)).toContainText(t.verified);
        await expect(tile(page, name).locator('input[type=file]')).toHaveCount(0);
      }
      await expect(tile(page, t.cr)).toContainText(t.needsUpdate);
      await expect(tile(page, t.cr)).toContainText(t.reasonExpired);
      await expect(tile(page, t.developerLicence)).toContainText(t.reasonUnreadable);
      // A rejected document is replaced (as on mobile): only those two tiles take a file.
      await expect(page.locator('input[type=file]')).toHaveCount(2);
      await expect(page.getByLabel(t.replace)).toHaveCount(2);
      await expect(page.getByRole('button', { name: t.resubmit })).toBeDisabled();
      expect(await seriousAxe(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`verification-resubmit-${locale}.png`, { fullPage: true });

      await tile(page, t.cr).getByLabel(t.expiry).fill('2028-01-31');
      await tile(page, t.cr).getByLabel(t.replace).setInputFiles(FILES.pdf());
      await expect(tile(page, t.cr)).toContainText(t.received);
      await expect(page.getByRole('button', { name: t.resubmit })).toBeDisabled();
      await tile(page, t.developerLicence).getByLabel(t.expiry).fill('2028-02-29');
      await dropFile(tile(page, t.developerLicence).getByText(t.drop), FILES.png());
      await expect(tile(page, t.developerLicence)).toContainText(t.received);

      await page.getByRole('button', { name: t.resubmit }).click();
      await expect(page.getByText(t.waiting)).toBeVisible();
      expect(backend.callsTo('/me/verification/resubmit')).toHaveLength(1);
      expect(backend.callsTo('/me/verification/submit')).toHaveLength(0);
      expect(backend.uploadsOf().map((request) => backend.fieldOf(request, 'doc_type')).sort()).toEqual(['cr_certificate', 'developer_licence']);
    });
  });
}

test('an infected file shows the mobile message and is not retried', async ({ page, context, baseURL }) => {
  const backend = new DocumentsBackend(new URL(baseURL!).origin);
  backend.queueUpload('photo_id', apiErrorAnswer(422, 'FILE_INFECTED'));
  await backend.install(context);
  await openSignedIn(page, 'en');
  await tile(page, 'Photo ID').getByLabel('Choose file').setInputFiles(FILES.pdf());
  await expect(tile(page, 'Photo ID')).toContainText('This file could not be accepted. Upload a different copy.');
  await expect(tile(page, 'Photo ID').getByRole('button', { name: 'Retry' })).toHaveCount(0);
});

test('a file of another type is refused before sending', async ({ page, context, baseURL }) => {
  const backend = new DocumentsBackend(new URL(baseURL!).origin);
  await backend.install(context);
  await openSignedIn(page, 'en');
  await tile(page, 'Photo ID').getByLabel('Choose file').setInputFiles({ name: 'sample.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a AQARATI TEST DOCUMENT') });
  await expect(tile(page, 'Photo ID')).toContainText('Use a PDF, JPG or PNG file.');
  expect(backend.uploadsOf()).toHaveLength(0);
});

test('rejected: the reapply date and the reason, nothing to upload', async ({ page, context, baseURL }) => {
  const backend = new DocumentsBackend(new URL(baseURL!).origin, {
    state: 'rejected',
    next_step: 'reapply_after',
    reapply_after: '2027-01-15',
    reason: { code: 'NAME_MISMATCH', message: 'Name does not match' },
  });
  await backend.install(context);
  await openSignedIn(page, 'en');
  await expect(page.getByText('You can apply again from 15 Jan 2027.')).toBeVisible();
  await expect(page.getByText('Reason: Name does not match')).toBeVisible();
  await expect(page.getByLabel('Choose file')).toHaveCount(0);
});

test('suspended: contact support, nothing to upload or send', async ({ page, context, baseURL }) => {
  const backend = new DocumentsBackend(new URL(baseURL!).origin, { state: 'suspended', next_step: 'contact_support' });
  backend.documents = [doc('photo_id', 'approved'), doc('agent_licence', 'approved', { expiry_date: '2027-06-30' }), doc('supporting', 'approved')];
  await backend.install(context);
  await openSignedIn(page, 'en');
  await expect(page.getByText('Access restricted. Contact support.')).toBeVisible();
  await expect(page.getByText('Contact Aqarati support about this role.')).toBeVisible();
  await expect(page.getByText('Expires 30 Jun 2027')).toBeVisible();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Submit for review' })).toHaveCount(0);
});

test('waiting for review: the review hours, nothing to upload or send', async ({ page, context, baseURL }) => {
  const backend = new DocumentsBackend(new URL(baseURL!).origin, { state: 'pending_verification', next_step: 'wait_for_review' });
  backend.documents = [doc('photo_id', 'pending_review'), doc('agent_licence', 'pending_review'), doc('supporting', 'pending_review')];
  await backend.install(context);
  await openSignedIn(page, 'ar');
  await expect(page.getByText('نراجع الطلبات بحسب ترتيب وصولها. سنُعلمك.')).toBeVisible();
  await expect(page.getByText('قيد المراجعة')).toHaveCount(3);
  await expect(page.locator('input[type=file]')).toHaveCount(0);
});
