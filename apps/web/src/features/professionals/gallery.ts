/**
 * The photo shown after a key press in the portfolio gallery: the arrow keys follow the reading direction (Arrow
 * Left is "next" on an Arabic page) and wrap around; Home and End go to the first and last photo. null: the key is
 * not a gallery key.
 */
export function galleryStep(index: number, count: number, key: string, dir: 'ltr' | 'rtl'): number | null {
  const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  const wrap = (next: number) => ((next % count) + count) % count;
  if (key === forward) return wrap(index + 1);
  if (key === back) return wrap(index - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
