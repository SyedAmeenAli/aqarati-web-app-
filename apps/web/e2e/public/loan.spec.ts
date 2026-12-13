import { expect, test } from '../support/test';
import { answerApi, noticeSeen, seriousAxe } from './browser-api';

// The Loan Calculator in English and Arabic: built-in defaults, loan_defaults of GET /app/config, ?price= from a
// listing, both digit sets, the OMR amount with three decimals, the disclaimer, the cache header, screenshots, axe.
const TEXT = {
  en: {
    dir: 'ltr',
    title: 'Loan payment',
    price: 'Property price',
    down: 'Down payment',
    rate: 'Interest rate (per year)',
    term: 'Loan term',
    monthly: 'Monthly payment',
    hint: 'Enter the numbers above and the result appears here.',
    indicative: 'Indicative only',
    disclaimer: 'Estimates only. This is not a loan offer or financial advice. Check real terms with your bank.',
    notNumber: 'Enter a number',
    // 125,000 OMR at 20 % down, 5.5 %, 20 years.
    monthly125k: 'OMR 687.887',
    // The same price at the config's 10 % down, 4.75 %, 25 years.
    monthlyConfig: 'OMR 641.382',
    typedPrice: '125000',
  },
  ar: {
    dir: 'rtl',
    title: 'دفعة القرض',
    price: 'سعر العقار',
    down: 'الدفعة الأولى',
    rate: 'نسبة الفائدة (سنوياً)',
    term: 'مدة القرض',
    monthly: 'الدفعة الشهرية',
    hint: 'أدخل الأرقام أعلاه لتظهر النتيجة هنا.',
    indicative: 'تقديري فقط',
    disclaimer: 'تقديرات فقط. هذا ليس عرض تمويل ولا نصيحة مالية. تحقق من الشروط الفعلية مع بنكك.',
    notNumber: 'أدخل رقماً',
    monthly125k: '‏٦٨٧٫٨٨٧ ر.ع.‏',
    monthlyConfig: '‏٦٤١٫٣٨٢ ر.ع.‏',
    typedPrice: '١٢٥٠٠٠',
  },
} as const;

const CONFIG = { min_supported_version: null, min_web_build: null, flags: {} };

for (const locale of ['en', 'ar'] as const) {
  const t = TEXT[locale];

  test.describe(`/${locale}/loan-calculator`, () => {
    test.beforeEach(async ({ context }) => {
      await noticeSeen(context);
    });

    test('static page with the built-in defaults, the disclaimer and the day-long cache', async ({ page, context }) => {
      await answerApi(context, '/app/config', () => ({ status: 200, body: CONFIG }));
      const response = await page.goto(`/${locale}/loan-calculator`);
      expect(response?.status()).toBe(200);
      expect(response?.headers()['cache-control']).toBe('public, s-maxage=86400');
      expect(response?.headers()['set-cookie']).toBeUndefined();
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
      await expect(page.getByLabel(t.price)).toHaveValue('');
      await expect(page.getByLabel(t.down)).toHaveValue('20');
      await expect(page.getByLabel(t.rate)).toHaveValue('5.5');
      await expect(page.getByLabel(t.term)).toHaveValue('20');
      await expect(page.getByText(t.hint)).toBeVisible();
      await expect(page.getByText(t.indicative)).toBeVisible();
      await expect(page.getByText(t.disclaimer)).toBeVisible();
      expect(await page.locator('script[type="application/ld+json"]').count()).toBe(0);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('typed in either digit set: the monthly payment in OMR with three decimals', async ({ page, context }) => {
      await answerApi(context, '/app/config', () => ({ status: 200, body: CONFIG }));
      await page.goto(`/${locale}/loan-calculator`);
      await page.getByLabel(t.price).fill(t.typedPrice);
      await expect(page.getByTestId('loan-monthly')).toHaveText(t.monthly125k);
      await page.getByLabel(t.rate).fill('x');
      await expect(page.getByText(t.notNumber)).toBeVisible();
      await expect(page.getByTestId('loan-monthly')).toHaveCount(0);
      await expect(page.getByText(t.disclaimer)).toBeVisible();
    });

    test('a price over 12 whole digits shows the field error and the hint, never blank amounts', async ({ page, context }) => {
      await answerApi(context, '/app/config', () => ({ status: 200, body: CONFIG }));
      await page.goto(`/${locale}/loan-calculator`);
      await page.getByLabel(t.price).fill('1234567890123456');
      await expect(page.getByText(t.notNumber)).toBeVisible();
      await expect(page.getByLabel(t.price)).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByTestId('loan-monthly')).toHaveCount(0);
      await expect(page.getByText(t.hint)).toBeVisible();
      await page.getByLabel(t.price).fill('999999999999');
      await expect(page.getByTestId('loan-monthly')).toHaveText(/[0-9٠-٩]/);
    });

    test('?price= from a listing fills the price', async ({ page, context }) => {
      await answerApi(context, '/app/config', () => ({ status: 200, body: CONFIG }));
      await page.goto(`/${locale}/loan-calculator?price=125000.000`);
      await expect(page.getByLabel(t.price)).toHaveValue('125000');
      await expect(page.getByTestId('loan-monthly')).toHaveText(t.monthly125k);
      await expect(page.getByText(t.monthly, { exact: true })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveScreenshot(`loan-${locale}.png`, { fullPage: true });
    });

    test('?price=abc is ignored: the defaults show', async ({ page, context }) => {
      await answerApi(context, '/app/config', () => ({ status: 200, body: CONFIG }));
      await page.goto(`/${locale}/loan-calculator?price=abc`);
      await expect(page.getByLabel(t.price)).toHaveValue('');
      await expect(page.getByLabel(t.down)).toHaveValue('20');
      await expect(page.getByText(t.hint)).toBeVisible();
    });

    test('loan_defaults of the config replace the built-in ones, but never a value already typed', async ({ page, context }) => {
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      const requests = await answerApi(context, '/app/config', () => ({
        status: 200,
        body: { ...CONFIG, loan_defaults: { down_payment_pct: 10, rate_pct: 4.75, term_years: 25 } },
      }));
      await context.route(/\/api\/v1\/app\/config/, async (route) => {
        await held;
        return route.fallback();
      });
      await page.goto(`/${locale}/loan-calculator?price=125000`);
      await page.getByLabel(t.term).fill('30');
      release();
      await expect(page.getByLabel(t.down)).toHaveValue('10');
      await expect(page.getByLabel(t.rate)).toHaveValue('4.75');
      await expect(page.getByLabel(t.term)).toHaveValue('30');
      await page.getByLabel(t.term).fill('25');
      await expect(page.getByTestId('loan-monthly')).toHaveText(t.monthlyConfig);
      expect(new URL(requests[0]!.url()).searchParams.get('platform')).toBe('web');
    });

    test('config unavailable: the built-in defaults stay', async ({ page, context }) => {
      const requests = await answerApi(context, '/app/config', () => 'abort');
      await page.goto(`/${locale}/loan-calculator?price=125000`);
      await expect.poll(() => requests.length).toBeGreaterThan(0);
      await expect(page.getByLabel(t.down)).toHaveValue('20');
      await expect(page.getByLabel(t.rate)).toHaveValue('5.5');
      await expect(page.getByLabel(t.term)).toHaveValue('20');
      await expect(page.getByTestId('loan-monthly')).toHaveText(t.monthly125k);
    });
  });
}
