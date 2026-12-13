import { describe, expect, it } from 'vitest';
import { ACTIVITY_TABS, detailRoute, stateTone, tabFrom } from '../../src/features/activity/model';

const ID = '0192a1b2-c3d4-7e5f-8a6b-000000000aa1';

describe('activity tabs', () => {
  it('has viewings, bookings, engagements and reviews, in that order', () => {
    expect(ACTIVITY_TABS).toEqual(['viewings', 'bookings', 'engagements', 'reviews']);
  });

  it('reads the tab from the URL, from a fixed list only', () => {
    expect(tabFrom('bookings')).toBe('bookings');
    expect(tabFrom('reviews')).toBe('reviews');
    for (const value of [null, undefined, '', 'admin', '__proto__', 'Viewings']) expect(tabFrom(value)).toBe('viewings');
  });

  it('opens each row on its detail route, in the page language', () => {
    expect(detailRoute('viewings', ID, 'en')).toBe(`/en/viewings/${ID}`);
    expect(detailRoute('bookings', ID, 'ar')).toBe(`/ar/bookings/${ID}`);
    expect(detailRoute('engagements', ID, 'en')).toBe(`/en/engagements/${ID}`);
    expect(detailRoute('reviews', ID, 'en')).toBe(`/en/reviews/${ID}`);
  });

  it('never builds a route from an ID that is not a UUID', () => {
    expect(detailRoute('viewings', '../admin', 'en')).toBeNull();
    expect(detailRoute('viewings', `${ID}/x`, 'en')).toBeNull();
  });

  it('gives each state a tone for its chip', () => {
    expect(stateTone('requested')).toBe('pending');
    expect(stateTone('pending_moderation')).toBe('pending');
    expect(stateTone('under_review')).toBe('pending');
    expect(stateTone('confirmed')).toBe('success');
    expect(stateTone('completed')).toBe('success');
    expect(stateTone('published')).toBe('success');
    expect(stateTone('declined')).toBe('danger');
    expect(stateTone('removed')).toBe('danger');
    expect(stateTone('cancelled')).toBe('neutral');
    expect(stateTone('expired')).toBe('neutral');
    expect(stateTone('something_new')).toBe('neutral');
  });
});
