import { describe, expect, it } from 'vitest';
import { CursorPager, type Page } from '../../src/features/professionals/pager';

type Row = { id: string };
const rows = (...ids: string[]): Row[] => ids.map((id) => ({ id }));
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

function pager(load: (cursor: string) => Promise<Page<Row>>, changes: string[] = []) {
  return new CursorPager<Row>({ items: rows('a'), nextCursor: 'c1', load, id: (row) => row.id, onChange: () => changes.push('change') });
}

describe('CursorPager (load more)', () => {
  it('appends the next page with the cursor the API gave and takes the new cursor', async () => {
    const seen: string[] = [];
    const p = pager(async (cursor) => {
      seen.push(cursor);
      return { items: rows('b', 'c'), next_cursor: null };
    });
    await p.more();
    expect(seen).toEqual(['c1']);
    expect(p.items.map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(p.nextCursor).toBeNull();
    await p.more();
    expect(seen).toEqual(['c1']);
  });

  it('is busy while a request runs and ignores a second click', async () => {
    const first = deferred<Page<Row>>();
    let calls = 0;
    const p = pager(() => {
      calls++;
      return first.promise;
    });
    const running = p.more();
    expect(p.loading).toBe(true);
    await p.more();
    expect(calls).toBe(1);
    first.resolve({ items: rows('b'), next_cursor: null });
    await running;
    expect(p.loading).toBe(false);
  });

  it('keeps the rows and offers a retry after a failure, for any kind of error', async () => {
    for (const error of [new Error('x'), 'text', undefined, { status: 500 }]) {
      let fail = true;
      const p = pager(async () => {
        if (fail) throw error;
        return { items: rows('b'), next_cursor: null };
      });
      await p.more();
      expect(p.failed).toBe(true);
      expect(p.loading).toBe(false);
      expect(p.items.map((r) => r.id)).toEqual(['a']);
      expect(p.nextCursor).toBe('c1');
      fail = false;
      await p.more();
      expect(p.failed).toBe(false);
      expect(p.items.map((r) => r.id)).toEqual(['a', 'b']);
    }
  });

  it('treats an answer of the wrong shape as a failure', async () => {
    const p = pager(async () => ({ items: 'nope', next_cursor: 5 }) as unknown as Page<Row>);
    await p.more();
    expect(p.failed).toBe(true);
    expect(p.loading).toBe(false);
    expect(p.items).toHaveLength(1);
  });

  it('never shows a row twice when pages overlap', async () => {
    const p = pager(async () => ({ items: rows('a', 'b'), next_cursor: null }));
    await p.more();
    expect(p.items.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('ignores the answer of a request that was started before a reset (a filter or tab change)', async () => {
    const old = deferred<Page<Row>>();
    const p = pager(() => old.promise);
    const running = p.more();
    p.reset({ items: rows('x'), nextCursor: 'n1' });
    expect(p.loading).toBe(false);
    old.resolve({ items: rows('stale'), next_cursor: null });
    await running;
    expect(p.items.map((r) => r.id)).toEqual(['x']);
    expect(p.nextCursor).toBe('n1');
    expect(p.loading).toBe(false);
  });

  it('ignores a failure of a request that was started before a reset', async () => {
    const old = deferred<Page<Row>>();
    const p = pager(() => old.promise);
    const running = p.more();
    p.reset({ items: rows('x'), nextCursor: null });
    old.reject(new Error('late'));
    await running;
    expect(p.failed).toBe(false);
  });

  it('ignores answers after it is disposed', async () => {
    const changes: string[] = [];
    const late = deferred<Page<Row>>();
    const p = pager(() => late.promise, changes);
    const running = p.more();
    p.dispose();
    const before = changes.length;
    late.resolve({ items: rows('z'), next_cursor: null });
    await running;
    expect(p.items.map((r) => r.id)).toEqual(['a']);
    expect(changes.length).toBe(before);
  });
});
