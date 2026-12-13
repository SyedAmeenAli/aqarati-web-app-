import { describe, expect, it } from 'vitest';
import { findInPages, isUuid } from '../../src/lib/lookup';
import { codePoints, fitCodePoints } from '../../src/lib/text-limit';

// A booking, an engagement or a review has no GET by id in the contract: the page finds it in the caller's own
// lists, page after page, up to a bound (as the app's repositories). Texts are counted in code points, as the API.
type Item = { id: string };
const pages = (...ids: string[][]) => ids.map((page, i) => ({ items: page.map((id) => ({ id })), next_cursor: i < ids.length - 1 ? `c${i + 1}` : null }));

describe('findInPages', () => {
  it('reads page after page until the item is found', async () => {
    const answers = pages(['a', 'b'], ['c', 'd'], ['e']);
    const cursors: (string | null)[] = [];
    const found = await findInPages<Item>(async (cursor) => {
      cursors.push(cursor);
      return answers[cursor ? Number(cursor.slice(1)) : 0]!;
    }, 'd', 5);
    expect(found).toEqual({ id: 'd' });
    expect(cursors).toEqual([null, 'c1']);
  });

  it('answers null after the last page', async () => {
    const answers = pages(['a'], ['b']);
    expect(await findInPages<Item>(async (cursor) => answers[cursor ? 1 : 0]!, 'z', 5)).toBeNull();
  });

  it('stops at the page bound', async () => {
    let reads = 0;
    const found = await findInPages<Item>(async () => {
      reads++;
      return { items: [{ id: 'x' }], next_cursor: 'more' };
    }, 'z', 3);
    expect(found).toBeNull();
    expect(reads).toBe(3);
  });

  it('compares ids without case', async () => {
    expect(await findInPages<Item>(async () => ({ items: [{ id: 'AB' }], next_cursor: null }), 'ab', 1)).toEqual({ id: 'AB' });
  });
});

describe('isUuid', () => {
  it('accepts a UUID and nothing else', () => {
    expect(isUuid('0192a1b2-c3d4-7e5f-8a6b-000000007201')).toBe(true);
    expect(isUuid('../etc')).toBe(false);
    expect(isUuid('0192a1b2-c3d4-7e5f-8a6b-00000000720')).toBe(false);
  });
});

describe('code points', () => {
  it('counts an emoji as its code points, as the API', () => {
    expect(codePoints('ab')).toBe(2);
    expect(codePoints('👍')).toBe(1);
    expect(codePoints('عقار')).toBe(4);
  });

  it('cuts between characters only', () => {
    expect(fitCodePoints('abc', 2)).toBe('ab');
    // A flag is two code points: it is dropped whole, never split.
    expect(fitCodePoints('a🇴🇲', 2)).toBe('a');
    expect(fitCodePoints('short', 10)).toBe('short');
  });
});
