import type { Messages } from '../../lib/messages';

// The page's own first action, beside Call and WhatsApp: Book on a provider's page, Request an engagement on a
// professional's page (T324). Plain data, so the server page can hand it to the client island. Signed out, the page's
// sign-in link (`before`) is shown instead.
export type PrimaryAction =
  | { kind: 'book'; label: string; providerId: string; categories: { key: string; name: string }[]; texts: Messages['providerBooking'] }
  | { kind: 'engage'; label: string; professionalId: string; name: string; texts: Messages['engagementRequest'] };

/** The panel the action opens, under the actions. */
export const PRIMARY_PANEL_ID = 'primary-action-panel';
