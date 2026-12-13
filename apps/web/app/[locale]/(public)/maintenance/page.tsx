import { DirectoryBanner } from '../../../../src/components/public/DirectoryBanner';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState } from '../../../../src/components/public/EmptyState';
import { categoryName, shownCategories } from '../../../../src/features/maintenance/categories';
import { providersHref } from '../../../../src/features/maintenance/providers';
import { CategoryIcon } from '../../../../src/features/maintenance/CategoryIcon';
import { readCategories } from '../../../../src/features/maintenance/read';
import { isLocale } from '../../../../src/lib/locale';
import { messages } from '../../../../src/lib/messages';
import { publicMetadata } from '../../../../src/lib/seo';

// The maintenance services (architecture 126.1): the categories from the renderer (GET /maintenance/categories) with
// their English or Arabic names and the mobile app's icons, each leading to its providers. Indexed.

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { maintenance: t, header } = messages(locale);
  return publicMetadata({ locale, path: '/maintenance', title: `${t.metaTitle} | ${header.brand}`, description: t.metaDescription, siteName: header.brand });
}

export default async function MaintenancePage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { maintenance: t } = messages(locale);
  // Null when the renderer is not configured: the page shows no category. A failure shows the error page.
  const categories = shownCategories((await readCategories(locale)) ?? []);
  return (
    <main id="main" className="page directory">
      <DirectoryBanner title={t.title} lead={t.lead} photo="maint-home" />
      {categories.length > 0 ? (
        <section aria-labelledby="categories-title">
          <h2 id="categories-title" className="visually-hidden">
            {t.categoriesTitle}
          </h2>
          <ul className="category-grid">
            {categories.map((category) => (
              <li key={category.key}>
                <a className="category-card" data-category={category.key} href={providersHref(locale, category.key, {})}>
                  <span className="category-card__photo" aria-hidden="true" />
                  <span className="category-card__badge">
                    <CategoryIcon categoryKey={category.key} />
                  </span>
                  <span className="category-card__name">{categoryName(category, locale)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <EmptyState title={t.noCategoriesTitle} body={t.noCategoriesBody} />
      )}
    </main>
  );
}
