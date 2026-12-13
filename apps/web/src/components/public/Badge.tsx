export type BadgeTone = 'verified' | 'broker' | 'featured';

/** A short status label; its text is its accessible name. */
export function Badge({ tone, children }: { tone: BadgeTone; children: string }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}
