import { describe, expect, it } from 'vitest';
import { buildVersion, isOlderBuild } from '../../src/lib/version';

describe('buildVersion', () => {
  it('is year.month.DDHHmm of the build time in UTC', () => {
    expect(buildVersion(new Date('2026-11-18T15:30:59Z'))).toBe('2026.11.181530');
    expect(buildVersion(new Date('2027-01-05T09:07:00Z'))).toBe('2027.1.050907');
  });
});

describe('isOlderBuild', () => {
  it('compares dotted numbers part by part', () => {
    expect(isOlderBuild('2026.11.181530', '2026.11.181531')).toBe(true);
    expect(isOlderBuild('2026.11.181530', '2026.12.0')).toBe(true);
    expect(isOlderBuild('2026.9.300000', '2026.10.0')).toBe(true);
    expect(isOlderBuild('2026.11.181530', '2026.11.181530')).toBe(false);
    expect(isOlderBuild('2026.11.181530', '2026.10.0')).toBe(false);
    expect(isOlderBuild('2026.11.181530', '2026.11')).toBe(false);
    expect(isOlderBuild('2026.11', '2026.11.1')).toBe(true);
  });

  it('never asks for a reload without a usable minimum', () => {
    for (const minimum of [null, undefined, '', '0', 'abc1234', '2026.x.1', '1..2']) {
      expect(isOlderBuild('2026.11.181530', minimum), String(minimum)).toBe(false);
    }
  });

  it('asks a local or unversioned build to reload only for a real minimum', () => {
    expect(isOlderBuild('0', '2026.10.0')).toBe(true);
    expect(isOlderBuild('0', '0')).toBe(false);
  });
});
