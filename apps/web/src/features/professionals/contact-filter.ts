// Text from the API is shown as text only. The API sends no contact details to the renderer; this is an extra
// safeguard for free text (a phone number or email typed into a bio, a review or a name). It catches the usual
// phrasings, not every possible one, and is no replacement for the API's own rules.
//
// The work is bounded: the text is cut at 5,000 characters (at a word) before filtering, and every pattern has bounded
// repeats and starts from a marker (an "@", a label, a digit), so the time grows linearly with the length.

import { truncateByCodePoint } from './truncate';

const MAX_CHARS = 5000;
const WORD_SEARCH_CHARS = 200;

/** The text cut at a word boundary when it is longer than the limit, with an ellipsis. */
function limited(text: string): string {
  if (text.length <= MAX_CHARS) return text;
  const head = truncateByCodePoint(text, MAX_CHARS);
  const space = Math.max(head.lastIndexOf(' '), head.lastIndexOf('\n'), head.lastIndexOf('\t'));
  return `${space >= MAX_CHARS - WORD_SEARCH_CHARS ? head.slice(0, space) : head}…`;
}

const D = '[0-9\\u0660-\\u0669\\u06F0-\\u06F9]';
const NOT_DIGIT_BEFORE = `(?<!${D})`;
const NOT_DIGIT_AFTER = `(?!${D})`;

const LABEL = '[A-Za-z0-9-]{1,63}';
const LOCAL = '[A-Za-z0-9._%+-]{1,64}';
const TLD = '(?:com|net|org|om|co|info|edu|gov|biz|io|me|ae|sa|tv)';
const DOT_WORD = '(?:\\s{0,3}[\\[({]\\s{0,3}dot\\s{0,3}[\\])}]\\s{0,3}|\\s+dot\\s+|\\.)';
const AT_BRACKET = '\\s{0,3}[\\[({]\\s{0,3}at\\s{0,3}[\\])}]\\s{0,3}';

const EMAILS: RegExp[] = [
  // name@host.tld (letters of any language in the name and the host).
  /[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,5}\.\p{L}{2,24}/gu,
  // name (at) host (dot) tld, name[at]host.tld.
  new RegExp(`${LOCAL}${AT_BRACKET}${LABEL}(?:${DOT_WORD}${LABEL}){1,5}`, 'gi'),
  // name at host dot tld, name AT host.com: only with a known kind of ending, so prose stays readable.
  new RegExp(`${LOCAL}\\s+at\\s+${LABEL}(?:${DOT_WORD}${LABEL}){0,4}${DOT_WORD}${TLD}(?![A-Za-z0-9])`, 'gi'),
];

const INTERNATIONAL: RegExp[] = [
  // +968 / 00968 numbers, then any other international number.
  new RegExp(`${NOT_DIGIT_BEFORE}(?:\\+|00)\\s?968(?:[\\s.-]?${D}){8}${NOT_DIGIT_AFTER}`, 'g'),
  new RegExp(`${NOT_DIGIT_BEFORE}\\+${D}{1,3}(?:[\\s.-]?${D}){7,12}${NOT_DIGIT_AFTER}`, 'g'),
  // 968 without the plus, only when a valid Omani number follows ("968 sqm" stays).
  new RegExp(`${NOT_DIGIT_BEFORE}968[\\s.-]?[279\\u0662\\u0667\\u0669\\u06F2\\u06F7\\u06F9](?:[\\s.-]?${D}){7}${NOT_DIGIT_AFTER}`, 'g'),
];

// An Omani number without the country code: 8 digits, the first one 2 (landline) or 7 or 9 (mobile), in any grouping.
const BARE_NUMBER = new RegExp(`${NOT_DIGIT_BEFORE}[279\\u0662\\u0667\\u0669\\u06F2\\u06F7\\u06F9](?:[\\s.-]?${D}){7}${NOT_DIGIT_AFTER}`, 'g');
const YEAR_PAIR = /^(?:19|20)\d{2}[\s.-]?(?:19|20)\d{2}$/;
const CONTEXT_CHARS = 64;
// A phone word shortly before the number, in the same sentence (a colon, "is" or a line break may come between).
const PHONE_WORD =
  '(?:\\b(?:tel|telephone|call|phone|mobile|mob|cell|whats\\s?app|contact|reach|number|num|no\\.?|office|fax|hotline|direct\\s+line|enquir(?:y|ies)|inquir(?:y|ies)|booking|ring|text|message\\s+us)|\\b[MT]\\s?:|هاتف|تلفون|جوال|واتساب|اتصل|اتصال|تواصل|موبايل|رقم|استفسار|حجز|(?<![\\u0621-\\u064A])ت\\s?:)';
const STRONG_PHONE_WORD = '(?:\\b(?:tel|telephone|call|phone|mobile|mob|whats\\s?app|ring)|هاتف|تلفون|جوال|واتساب|اتصل)';
const SAME_SENTENCE = new RegExp(`${PHONE_WORD}[^.!?؟]{0,56}$`, 'i');
// After a strong phone word a sentence break may come first ("Call me. 91234567").
const AFTER_BREAK = new RegExp(`${STRONG_PHONE_WORD}[^]{0,24}$`, 'i');

function hideBareNumbers(text: string): string {
  return text.replace(BARE_NUMBER, (match, offset: number) => {
    if (YEAR_PAIR.test(match)) return match;
    const before = text.slice(Math.max(0, offset - CONTEXT_CHARS), offset);
    return SAME_SENTENCE.test(before) || AFTER_BREAK.test(before) ? '•••' : match;
  });
}

// A commercial registration, licence or tax number named in the text. At least five characters of number, so a year
// after the label ("Licence 2024") stays, and never a pair of years.
const NUMBER_LABEL =
  '(?:commercial\\s+(?:registration|record)|\\bregistration|\\bregistered|\\breg\\.?|\\bC\\.R\\.?|\\bCR\\b|\\blic\\b\\.?|licen[cs]e|سجل\\s+تجاري|رخصة|رقم\\s+القيد|\\bVAT\\b|\\btax(?:\\s+(?:number|no\\.?|id))?|\\bTRN\\b|السجل\\s+التجاري|رقم\\s+السجل|رقم\\s+الترخيص|الترخيص|الرقم\\s+الضريبي)';
const NUMBER_WORDS = '(?:(?:number|no\\.?|num\\.?|id|رقم)\\s{0,3}){0,2}(?:is\\s+)?[:#]?\\s{0,3}';
const NUMBER_VALUE = `(?:[A-Za-z]{1,8}[/-]?){0,4}${D}[${D.slice(1, -1)}./-]{4,24}`;
const LABELLED_NUMBER = new RegExp(`${NUMBER_LABEL}\\s{0,3}${NUMBER_WORDS}${NUMBER_VALUE}`, 'gi');
const TRAILING_YEARS = /(?:19|20)\d{2}\s?[-/]\s?(?:19|20)\d{2}\s*$/;

const LINKS: RegExp[] = [/(?:mailto:|tel:)\S{0,200}/gi, /(?:https?:\/\/)?wa\.me\/\S{0,200}/gi];

const SCRIPT_BLOCKS = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const OPEN_SCRIPT = /<(?:script|style)\b[\s\S]*$/i;
const TAGS = /<\/?[a-zA-Z!][^>]*>/g;

/**
 * Text fields are plain text: React never runs their markup, but a name or a bio that carries tags would show them
 * as characters. This drops script and style blocks with their content, then every other tag, and keeps the readable text.
 */
export function plainText(text: string): string {
  return text
    .replace(SCRIPT_BLOCKS, ' ')
    .replace(OPEN_SCRIPT, ' ')
    .replace(TAGS, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * The text without the usual forms of email, phone number, WhatsApp / tel / mailto link, registration and licence
 * number. A safeguard on top of the API's own rules; text longer than 5,000 characters is cut at a word.
 */
export function withoutContactDetails(text: string): string {
  let result = limited(plainText(text));
  for (const pattern of [...LINKS, ...EMAILS, ...INTERNATIONAL]) result = result.replace(pattern, '•••');
  result = hideBareNumbers(result);
  return result.replace(LABELLED_NUMBER, (match) => (TRAILING_YEARS.test(match) ? match : '•••'));
}
