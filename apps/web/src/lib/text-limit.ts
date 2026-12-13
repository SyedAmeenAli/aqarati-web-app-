// Text limits as the API counts them: in code points (an emoji is one or two, never a UTF-16 length), as the app's
// fitCodePoints. A cut happens only between characters as the reader sees them, so a flag or a letter with its mark
// is never split.

export function codePoints(text: string): number {
  return Array.from(text).length;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** `text` cut to at most `max` code points, between characters only. */
export function fitCodePoints(text: string, max: number): string {
  if (codePoints(text) <= max) return text;
  let out = '';
  let used = 0;
  for (const { segment } of graphemes.segment(text)) {
    const size = codePoints(segment);
    if (used + size > max) break;
    out += segment;
    used += size;
  }
  return out;
}
