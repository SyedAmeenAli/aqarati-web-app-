import { describe, expect, it } from 'vitest';
import { organizationJsonLd } from '../../src/features/professionals/json-ld';
import { truncateByCodePoint } from '../../src/features/professionals/truncate';
import { withoutContactDetails } from '../../src/features/professionals/text';
import { profile } from './fixtures';

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const EMOJI = '😀';

describe('cuts never split a character', () => {
  it('truncateByCodePoint steps back before a pair that straddles the cut and keeps whole characters', () => {
    for (const max of [159, 300, 5000]) {
      const text = `${'a'.repeat(max - 1)}${EMOJI}tail`;
      const out = truncateByCodePoint(text, max);
      expect(out).toBe('a'.repeat(max - 1));
      expect(out).not.toMatch(LONE_SURROGATE);
    }
    expect(truncateByCodePoint(`${'a'.repeat(298)}${EMOJI}b`, 300)).toBe(`${'a'.repeat(298)}${EMOJI}`);
    expect(truncateByCodePoint('short', 300)).toBe('short');
  });

  it('the contact filter cut at 5,000 characters leaves no lone surrogate', () => {
    const out = withoutContactDetails(`${'a'.repeat(4999)}${EMOJI}${'b'.repeat(50)}`);
    expect(out).not.toMatch(LONE_SURROGATE);
    expect(out.endsWith('…')).toBe(true);
  });

  it('the structured data description cut at 300 characters leaves no lone surrogate', () => {
    const ld = organizationJsonLd({ ...profile, bio: `${'a'.repeat(299)}${EMOJI}tail` }, 'en', '/x', null) as { description: string };
    expect(ld.description).not.toMatch(LONE_SURROGATE);
    expect(ld.description.length).toBeLessThanOrEqual(300);
  });
});
