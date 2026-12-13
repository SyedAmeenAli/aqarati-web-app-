'use client';

import { usePathname } from 'next/navigation';

/** Section links with the current section marked (aria-current), for the header and the drawer. */
export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname() ?? '';
  return (
    <ul>
      {links.map(({ href, label }) => {
        // Links with a query or a hash (Buy, Rent, Services) mark no section: the path alone cannot tell them apart.
        const plain = !/[?#]/.test(href);
        const current = plain && (path === href || path.startsWith(`${href}/`));
        return (
          <li key={href}>
            <a href={href} aria-current={current ? 'page' : undefined}>
              {label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
