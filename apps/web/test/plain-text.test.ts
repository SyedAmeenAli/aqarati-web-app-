import { describe, expect, it } from 'vitest';
import { plainText, withoutContactDetails } from '../src/features/professionals/text';

describe('plainText', () => {
  it('drops tags and keeps the readable words', () => {
    expect(plainText('<img src=x onerror="window.__xss = 4"> Builders <b>bold</b>')).toBe('Builders bold');
  });
  it('drops script blocks with their content', () => {
    expect(plainText('Hello <script>window.__xss = 5</script>world')).toBe('Hello world');
    expect(plainText('Hi <script>alert(1)')).toBe('Hi');
  });
  it('keeps plain text and comparisons', () => {
    expect(plainText('3 < 5 and 7 > 2')).toBe('3 < 5 and 7 > 2');
    expect(plainText('فيلا للبيع')).toBe('فيلا للبيع');
  });
  it('is applied by withoutContactDetails', () => {
    expect(withoutContactDetails('<b>Gulf</b> Builders')).toBe('Gulf Builders');
  });
});
