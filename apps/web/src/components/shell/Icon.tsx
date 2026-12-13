import { createElement } from 'react';
import { AQ_ICONS } from './aq-icons';

// The line icons of the mobile app (packages/design-tokens/assets/icons/aq), decorative only: the text next to
// them names the action. Direction-implying icons carry icon--directional, which the stylesheet mirrors in
// right-to-left pages. "arrow" is the app's chevron.
export type IconName = 'arrow' | (string & {});

const ALIASES: Record<string, string> = { arrow: 'chevron-right' };

export function Icon({ name }: { name: IconName }) {
  const icon = AQ_ICONS[ALIASES[name] ?? name];
  return (
    <svg
      className={name === 'arrow' || name.startsWith('chevron-') ? 'icon icon--directional' : 'icon'}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
      fill={icon && icon.fill !== 'none' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icon?.shapes.map(([tag, attrs], i) => createElement(tag, { key: i, ...toProps(attrs) }))}
    </svg>
  );
}

/** SVG attribute names to React props (the icon files use only geometry attributes). */
function toProps(attrs: Record<string, string>): Record<string, string> {
  return attrs;
}
