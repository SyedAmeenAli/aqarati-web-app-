import { expect, test } from '../support/test';
import { CONTACT, telHref } from '../../src/features/about/contact';
import { noticeSeen, seriousAxe } from './browser-api';

// The About pages (T331), moved from the separate About site to /<locale>/about-us: every page in English and
// Arabic with the old site's words (the headings below are copied from its content files), the day-long cache, the
// SEO tags, no tracking script and no form, screenshots and axe. The pages call no API, so no API answer is needed.
const PAGES: { page: string; en: string; ar: string }[] = [
  { page: '', en: 'Property, without the guesswork.', ar: 'العقار، بلا تخمين.' },
  { page: '/about', en: 'Why Aqarati?', ar: 'لماذا عقاراتي؟' },
  { page: '/how-it-works', en: 'How Aqarati works', ar: 'كيف تعمل عقاراتي' },
  { page: '/for-buyers', en: 'Looking for your next place?', ar: 'تبحث عن مكانك القادم؟' },
  { page: '/for-property-owners', en: 'Your property deserves more than a listing.', ar: 'عقارك يستحق أكثر من مجرد إعلان.' },
  { page: '/for-agents', en: 'Manage your property presence on Aqarati.', ar: 'أدِر حضورك العقاري على عقاراتي.' },
  { page: '/for-professionals', en: 'Everything around the property.', ar: 'كل ما يحيط بالعقار.' },
  { page: '/for-developers', en: 'Show the whole development.', ar: 'اعرض المشروع كاملًا.' },
  { page: '/for-construction', en: 'Build what comes next.', ar: 'ابنِ ما هو قادم.' },
  { page: '/for-design', en: 'Design spaces people want to live in.', ar: 'صمّم مساحات يرغب الناس في العيش فيها.' },
  { page: '/verification', en: 'Trust should be visible.', ar: 'الثقة يجب أن تكون ظاهرة.' },
  { page: '/aqarati-broker', en: 'Aqarati can handle the journey.', ar: 'عقاراتي تتولى الرحلة معك.' },
  { page: '/ecosystem', en: 'Oman. Property. People. Trust.', ar: 'عُمان. العقار. الناس. الثقة.' },
  { page: '/faq', en: 'Questions, answered.', ar: 'أسئلة وإجابات.' },
  { page: '/contact', en: "Let's talk.", ar: 'لنتحدث.' },
];

const name = (page: string) => (page === '' ? 'home' : page.slice(1));

for (const locale of ['en', 'ar'] as const) {
  test.describe(`/${locale}/about-us`, () => {
    test.beforeEach(async ({ context }) => {
      await noticeSeen(context);
    });

    for (const { page, ...heading } of PAGES) {
      test(`${name(page)}: the old site's words, SEO tags, cached for a day, no tracking`, async ({ page: tab, baseURL }) => {
        const own = new URL(baseURL!).host;
        const others: string[] = [];
        tab.on('request', (request) => {
          const host = new URL(request.url()).host;
          if (host !== own) others.push(request.url());
        });
        const path = `/${locale}/about-us${page}`;
        const response = await tab.goto(path);
        expect(response?.status()).toBe(200);
        expect(response?.headers()['cache-control']).toBe('public, s-maxage=86400');
        expect(response?.headers()['set-cookie']).toBeUndefined();
        await expect(tab.locator('html')).toHaveAttribute('lang', locale);
        await expect(tab.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
        const h1 = tab.getByRole('heading', { level: 1 });
        await expect(h1).toHaveCount(1);
        for (const part of heading[locale].split(/(?<=،|,) /)) await expect(h1).toContainText(part);

        // canonical, hreflang (en, ar, x-default) and Open Graph
        const head = tab.locator('head');
        await expect(head.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${path}$`));
        for (const [lang, target] of [['en', 'en'], ['ar', 'ar'], ['x-default', 'en']]) {
          await expect(head.locator(`link[rel="alternate"][hreflang="${lang}"]`)).toHaveAttribute('href', new RegExp(`/${target}/about-us${page}$`));
        }
        await expect(head.locator('meta[property="og:url"]')).toHaveAttribute('content', new RegExp(`${path}$`));
        await expect(head.locator('meta[property="og:title"]')).toHaveAttribute('content', /\S/);
        await expect(head.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);

        // No tracking: every script comes from this host, nothing is requested from another host, no form.
        const scripts = await tab.locator('script[src]').evaluateAll((nodes) => nodes.map((node) => (node as HTMLScriptElement).src));
        for (const src of scripts) expect(new URL(src).host, src).toBe(own);
        const html = (await response!.text()).toLowerCase();
        for (const word of ['googletagmanager', 'google-analytics', 'gtag(', 'fbq(', 'clarity.ms', 'hotjar', 'segment.com', 'plausible', 'vercel-insights', '/_vercel/']) {
          expect(html, word).not.toContain(word);
        }
        await expect(tab.getByRole('main').locator('form')).toHaveCount(0);
        await tab.waitForLoadState('networkidle');
        expect(others).toEqual([]);

        expect(await seriousAxe(tab)).toEqual([]);
        await expect(tab).toHaveScreenshot(`about-${name(page)}-${locale}.png`, { fullPage: true });
      });
    }

    test('the About links reach every page in the same language', async ({ page: tab }) => {
      await tab.goto(`/${locale}/about-us`);
      const nav = tab.getByRole('navigation', { name: locale === 'ar' ? 'استكشف' : 'Explore' });
      await nav.getByRole('link', { name: locale === 'ar' ? 'المنظومة' : 'The ecosystem' }).click();
      await expect(tab).toHaveURL(new RegExp(`/${locale}/about-us/ecosystem$`));
      await expect(tab.getByRole('heading', { level: 1 })).toHaveText(locale === 'ar' ? 'عُمان. العقار. الناس. الثقة.' : 'Oman. Property. People. Trust.');
    });

    test('the Legal links and the fee note open the /legal pages', async ({ page: tab }) => {
      await tab.goto(`/${locale}/about-us`);
      const main = tab.getByRole('main');
      const legal = main.getByRole('navigation', { name: locale === 'ar' ? 'قانوني' : 'Legal' }).getByRole('link');
      await expect(legal).toHaveCount(2);
      await expect(legal.nth(0)).toHaveAttribute('href', `/${locale}/legal/privacy`);
      await expect(legal.nth(1)).toHaveAttribute('href', `/${locale}/legal/terms`);
      await main.getByRole('link', { name: locale === 'ar' ? 'راجع الشروط المعمول بها' : 'See applicable terms' }).click();
      await expect(tab).toHaveURL(new RegExp(`/${locale}/legal/terms$`));
      await expect(tab.getByRole('heading', { level: 1 })).toBeVisible();
    });

    test('any other About page, the old legal pages included, is not found', async ({ page: tab }) => {
      for (const page of ['/blog', '/en', '/about-us', '/FAQ', '/privacy', '/cookies', '/terms']) {
        const response = await tab.goto(`/${locale}/about-us${page}`);
        expect(response?.status(), page).toBe(404);
      }
    });
  });
}

test('/ar/about-us is right to left with the old site Arabic text', async ({ page, context }) => {
  await noticeSeen(context);
  await page.goto('/ar/about-us');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const main = page.getByRole('main');
  for (const text of [
    'المنظومة العقارية في عُمان',
    'طريقة أبسط لاكتشاف العقار، والتواصل مع مهنيين موثوقين، والمضي في الرحلة بثقة.',
    'مبنية على الثقة.',
    'تجمع عقاراتي اكتشاف العقار والمهنيين الموثوقين ورحلة المنزل الأوسع في منظومة واحدة.',
    'حيثما تنطبق رسوم الخدمة / الراحة من عقاراتي، فإن النسبة هي 2٪ من قيمة المعاملة المكتملة المعنية.',
    'رحلتك العقارية تبدأ بالوضوح.',
  ]) {
    await expect(main.getByText(text, { exact: true }).first()).toBeVisible();
  }
});

for (const locale of ['en', 'ar'] as const) {
  test(`/${locale}/about-us/contact shows both support contacts (CONTACT) as links, and no form`, async ({ page, context }) => {
    await noticeSeen(context);
    await page.goto(`/${locale}/about-us/contact`);
    const main = page.getByRole('main');
    await expect(main.locator('a[href^="mailto:"]')).toHaveText(CONTACT.email);
    await expect(main.locator('a[href^="mailto:"]')).toHaveAttribute('href', /^mailto:[^@]+@[^@]+$/);
    await expect(main.locator('a[href^="tel:"]')).toHaveText(CONTACT.phone);
    await expect(main.locator('a[href^="tel:"]')).toHaveAttribute('href', telHref(CONTACT.phone));
    await expect(page.locator('form[method="post" i], textarea')).toHaveCount(0);
  });
}
