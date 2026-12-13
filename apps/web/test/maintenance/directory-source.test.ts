import { describe, expect, it } from 'vitest';
import { brokerHref } from '../../src/features/aqarati_broker/brokers';
import { directoryEntry } from '../../src/components/public/directory/directory-source';
import { formatDate } from '../../src/features/professionals/text';
import en from '../../messages/en.json';
import ar from '../../messages/ar.json';
import { profile } from '../professionals/fixtures';
import { BROKER_ID, PROVIDER_ID, brokerSummary, providerCard } from './fixtures';

const MEDIA = 'https://media.example.test';

describe('directory entries (one directory component for firms, providers and brokers)', () => {
  it('a provider card: its categories as the line, its office as the pin, the verified badge', () => {
    const entry = directoryEntry({ kind: 'providers', category: 'plumber', query: {}, categoryNames: { plumber: 'Plumber', ac: 'AC' } }, providerCard, 'en', MEDIA);
    expect(entry).toEqual({
      id: PROVIDER_ID,
      pins: [{ lat: 23.5957, lng: 58.4085 }],
      item: {
        id: PROVIDER_ID,
        name: 'Blue Pipe Plumbing',
        href: `/en/maintenance/providers/${PROVIDER_ID}/blue-pipe-plumbing`,
        logoUrl: 'https://media.example.test/public/e2e/org/logo.webp',
        line: 'Plumber · AC',
        rating: 4.2,
        reviewCount: 9,
        verified: true,
        coverKind: 'maintenance',
      },
    });
    const bare = directoryEntry({ kind: 'providers', category: 'plumber', query: {}, categoryNames: {} }, { ...providerCard, location: null, rating_count: 0, logo_url: 'https://evil.example/x.png', categories: ['roofing'] }, 'en', MEDIA);
    expect(bare.pins).toEqual([]);
    expect(bare.item).toMatchObject({ rating: null, logoUrl: null, line: 'roofing' });
  });

  it('a broker card: the Aqarati Broker badge, the listings and the member-since date, no pin', () => {
    const entry = directoryEntry({ kind: 'brokers', lines: { cardLine: en.brokers.cardLine } }, brokerSummary, 'en', MEDIA);
    expect(entry).toEqual({
      id: BROKER_ID,
      pins: [],
      item: { id: BROKER_ID, name: 'Salim A.', href: `/en/brokers/${BROKER_ID}/salim-a`, logoUrl: null, line: `Listings: 2 · Member since ${formatDate('2026-03-15', 'en')}`, rating: null, reviewCount: 0, verified: true, badge: 'aqarati_broker', coverKind: 'broker' },
    });
    const arabic = directoryEntry({ kind: 'brokers', lines: { cardLine: ar.brokers.cardLine } }, brokerSummary, 'ar', MEDIA);
    expect(arabic.item.line).toContain('٢');
    expect(arabic.item.href).toBe(brokerHref(brokerSummary, 'ar'));
  });

  it('a firm card is unchanged', () => {
    const entry = directoryEntry({ kind: 'professionals', query: { type: 'construction' }, lines: en.professionals }, { ...profile, pins: profile.pins }, 'en', MEDIA);
    expect(entry.item).toMatchObject({ name: 'Gulf Builders', line: 'Construction company', verified: true });
    expect(entry.item).not.toHaveProperty('badge');
    expect(entry.pins).toEqual([{ lat: 23.5957, lng: 58.4085 }]);
  });
});
