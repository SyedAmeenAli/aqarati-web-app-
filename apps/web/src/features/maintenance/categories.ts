import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';

// The maintenance categories come from the API (GET /maintenance/categories), with English and Arabic names. Only a
// key in that list is a category page; anything else is 404 without asking the API for its providers (the API would
// answer an empty page for an unknown key).

export type ServiceCategory = components['schemas']['ServiceCategory'];

/** The icons of packages/design-tokens/assets/icons/aq the category grid uses, copied by tokens/sync.mjs. */
export const CATEGORY_ICONS = ['wrench', 'sunrise', 'sun', 'interior', 'construction'] as const;
export type CategoryIconName = (typeof CATEGORY_ICONS)[number];

/** The icon of a category, as the mobile app (maintenance_labels.dart): the design's four, construction for any other. */
export function categoryIcon(key: string): CategoryIconName {
  switch (key) {
    case 'plumber':
      return 'wrench';
    case 'pool':
      return 'sunrise';
    case 'ac':
      return 'sun';
    case 'kitchen':
      return 'interior';
    default:
      return 'construction';
  }
}

export function categoryName(category: Pick<ServiceCategory, 'name_en' | 'name_ar'>, locale: Locale): string {
  return locale === 'ar' ? category.name_ar : category.name_en;
}

/** The categories to show: the active ones, in display order (sort_order, then the API's order). */
export function shownCategories(list: readonly ServiceCategory[]): ServiceCategory[] {
  const order = (category: ServiceCategory) => category.sort_order ?? Number.MAX_SAFE_INTEGER;
  return list.filter((category) => category.active !== false).sort((a, b) => order(a) - order(b));
}

/** The shown category of a URL key, or undefined (the page is then 404). */
export function findCategory(list: readonly ServiceCategory[], key: string): ServiceCategory | undefined {
  return shownCategories(list).find((category) => category.key === key);
}

/** Category key → name in the page language, for the provider cards and profiles. */
export function categoryNames(list: readonly ServiceCategory[], locale: Locale): Record<string, string> {
  return Object.fromEntries(list.map((category) => [category.key, categoryName(category, locale)]));
}
