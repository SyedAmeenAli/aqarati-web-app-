import { categoryIcon } from './categories';

/**
 * The icon of a maintenance category, the same as the mobile app's. The SVG (black strokes, from
 * packages/design-tokens) is a CSS mask, so it takes the text colour of either theme. Decorative: the name is next to it.
 */
export function CategoryIcon({ categoryKey }: { categoryKey: string }) {
  return <span className={`category-icon category-icon--${categoryIcon(categoryKey)}`} aria-hidden="true" />;
}
