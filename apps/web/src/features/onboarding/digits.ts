// Digit helpers shared by the sign-up, phone code and reset pages (kept apart from rules.ts, so each page's chunk
// carries only what it uses).

/** Arabic-Indic (U+0660) and Eastern Arabic-Indic (U+06F0) digits as ASCII. */
export function normaliseDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/** ASCII digits shown as Arabic-Indic. */
export function toArabicDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));
}
