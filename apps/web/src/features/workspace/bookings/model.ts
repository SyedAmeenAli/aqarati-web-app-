// Maintenance bookings (W6): states, filters, the actions of each side (updateBooking's table) and the amount paid
// sent with complete. Pure.
import type { components } from '../../../api/generated/openapi';
import { latinDigits, type Tone } from '../business';

export type Booking = components['schemas']['Booking'];
export type BookingAction = components['schemas']['BookingAction'];

export const BOOKING_FILTERS = ['all', 'requested', 'confirmed', 'completed', 'declined', 'cancelled'] as const;
export type BookingFilter = (typeof BOOKING_FILTERS)[number];

export function bookingFilterFrom(value: string | null | undefined): BookingFilter {
  return (BOOKING_FILTERS as readonly string[]).includes(value ?? '') ? (value as BookingFilter) : 'all';
}

/**
 * The provider confirms or declines a request and completes or cancels a confirmed booking; the requester cancels a
 * requested or confirmed one (either party may cancel a confirmed booking).
 */
export function bookingActions(booking: Pick<Booking, 'my_role' | 'state'>): BookingAction[] {
  if (booking.my_role === 'provider') {
    if (booking.state === 'requested') return ['confirm', 'decline'];
    if (booking.state === 'confirmed') return ['complete', 'cancel'];
    return [];
  }
  if (booking.my_role === 'requester' && (booking.state === 'requested' || booking.state === 'confirmed')) return ['cancel'];
  return [];
}

export function bookingTone(state: string): Tone {
  return state === 'completed' || state === 'confirmed' ? 'success' : state === 'requested' ? 'pending' : state === 'declined' ? 'danger' : 'neutral';
}

/** The amount the customer paid: optional, at least 0, up to three decimals; sent with exactly three (Money). */
export function amountOmr(text: string): { ok: true; value: string | null } | { ok: false } {
  const value = latinDigits(text.trim());
  if (value === '') return { ok: true, value: null };
  if (!/^\d{1,9}(\.\d{1,3})?$/.test(value)) return { ok: false };
  const [whole, fraction = ''] = value.split('.');
  return { ok: true, value: `${BigInt(whole!).toString()}.${fraction.padEnd(3, '0')}` };
}
