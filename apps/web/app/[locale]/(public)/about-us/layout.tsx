import type { ReactNode } from 'react';
import '../../../../src/features/about/about.css';

// The About pages (T331): their own styles (.about-*), inside the public shell of the (public) layout.
export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
