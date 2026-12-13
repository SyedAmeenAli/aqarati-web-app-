/** The text cut to at most `max` UTF-16 units, never between the two halves of a character (an emoji, for example). */
export function truncateByCodePoint(text: string, max: number): string {
  if (text.length <= max) return text;
  const lastUnit = text.charCodeAt(max - 1);
  const splitsPair = lastUnit >= 0xd800 && lastUnit <= 0xdbff;
  return text.slice(0, splitsPair ? max - 1 : max);
}
