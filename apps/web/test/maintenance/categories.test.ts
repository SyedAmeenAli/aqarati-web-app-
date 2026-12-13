import { describe, expect, it } from 'vitest';
import { categoryIcon, categoryName, categoryNames, findCategory, shownCategories } from '../../src/features/maintenance/categories';
import { categories } from './fixtures';

describe('maintenance categories', () => {
  it('uses the same icons as the mobile app: the four of the design, construction for any other', () => {
    expect(['plumber', 'pool', 'ac', 'kitchen', 'roofing'].map(categoryIcon)).toEqual(['wrench', 'sunrise', 'sun', 'interior', 'construction']);
  });

  it('names a category in the page language', () => {
    expect(categoryName(categories[0]!, 'en')).toBe('Plumber');
    expect(categoryName(categories[0]!, 'ar')).toBe('سباك');
    expect(categoryNames(categories, 'ar')).toEqual({ plumber: 'سباك', pool: 'مسابح', ac: 'تكييف', kitchen: 'مطابخ' });
  });

  it('shows active categories in their display order; an inactive or unknown key is no category page', () => {
    const list = [{ ...categories[1]!, sort_order: 9 }, categories[0]!, { ...categories[2]!, active: false }, { ...categories[3]!, sort_order: undefined }];
    expect(shownCategories(list).map((item) => item.key)).toEqual(['plumber', 'pool', 'kitchen']);
    expect(findCategory(list, 'plumber')?.key).toBe('plumber');
    for (const key of ['ac', 'roofing', 'Plumber', '', '../plumber']) expect(findCategory(list, key), key).toBeUndefined();
  });
});
