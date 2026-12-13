// "Load more" of a cursor list (the directory, the reviews, the projects of a firm): the next page is read with the
// cursor the API gave, the shown rows stay when a page fails, and an answer that arrives after a reset (a filter or
// tab change) or after the list is gone is ignored, so old and new rows are never mixed.

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export class CursorPager<T> {
  private shown: T[];
  private cursor: string | null;
  private busy = false;
  private broken = false;
  /** Counts the requests and the resets: only the answer of the latest one is used. */
  private generation = 0;
  private readonly load: (cursor: string) => Promise<Page<T>>;
  private readonly id: (item: T) => string;
  private readonly onChange: () => void;

  constructor({ items, nextCursor, load, id, onChange = () => {} }: { items: T[]; nextCursor: string | null; load: (cursor: string) => Promise<Page<T>>; id: (item: T) => string; onChange?: () => void }) {
    this.shown = items;
    this.cursor = nextCursor;
    this.load = load;
    this.id = id;
    this.onChange = onChange;
  }

  get items(): readonly T[] {
    return this.shown;
  }
  get nextCursor(): string | null {
    return this.cursor;
  }
  get loading(): boolean {
    return this.busy;
  }
  get failed(): boolean {
    return this.broken;
  }

  /** Reads the next page (at most one request at a time). Never throws; a failure is `failed` and can be retried. */
  async more(): Promise<void> {
    if (this.busy || this.cursor === null) return;
    const mine = ++this.generation;
    this.busy = true;
    this.broken = false;
    this.onChange();
    try {
      const page = await this.load(this.cursor);
      if (mine !== this.generation) return;
      if (!Array.isArray(page?.items) || (page.next_cursor !== null && typeof page.next_cursor !== 'string')) throw new Error('unexpected page');
      const known = new Set(this.shown.map(this.id));
      this.shown = [...this.shown, ...page.items.filter((item) => !known.has(this.id(item)))];
      this.cursor = page.next_cursor;
    } catch {
      if (mine === this.generation) this.broken = true;
    } finally {
      if (mine === this.generation) {
        this.busy = false;
        this.onChange();
      }
    }
  }

  /** Starts over with a first page of a new filter or tab: whatever is still on its way is ignored. */
  reset({ items, nextCursor }: { items: T[]; nextCursor: string | null }): void {
    this.generation++;
    this.shown = items;
    this.cursor = nextCursor;
    this.busy = false;
    this.broken = false;
    this.onChange();
  }

  /** The list is gone: whatever is still on its way is ignored. */
  dispose(): void {
    this.generation++;
  }
}

/** Latest-request-wins for a request that is not a list, such as the map's pins for the visible box. */
export class LatestRequest {
  private current = 0;
  begin(): number {
    return ++this.current;
  }
  isCurrent(token: number): boolean {
    return token === this.current;
  }
  cancel(): void {
    this.current++;
  }
}
