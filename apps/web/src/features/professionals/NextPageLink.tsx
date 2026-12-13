import type { Messages } from '../../lib/messages';

/** A plain "next page" link for a list the browser cannot extend (no public API configured). Nothing without a next page. */
export function NextPageLink({ href, texts }: { href: string | null; texts: Pick<Messages['cards'], 'pagination' | 'next'> }) {
  if (!href) return null;
  return (
    <nav className="pagination" aria-label={texts.pagination}>
      <ul>
        <li>
          <a href={href} rel="next">
            {texts.next}
          </a>
        </li>
      </ul>
    </nav>
  );
}
