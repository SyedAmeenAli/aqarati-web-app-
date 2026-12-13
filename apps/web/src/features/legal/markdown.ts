// The legal texts are the app's own Markdown files (apps/mobile/assets/legal), turned into blocks at build time and
// rendered as React text: never as HTML. Only what the files use is accepted (headings 1 to 3, paragraphs, "- "
// lists); raw HTML or any other Markdown throws, which fails `next build` instead of showing it.

export type LegalBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] };

export class LegalSourceError extends Error {
  constructor(message: string) {
    super(`legal text: ${message}`);
    this.name = 'LegalSourceError';
  }
}

/** A tag, a closing tag, a comment or a processing instruction. A lone "<" or ">" in a sentence is text. */
const HTML = /<\s*[a-z!?/]/i;
/** Markdown the page does not render: emphasis, code, links and images. */
const INLINE = /\*\*|__|`|\]\(|!\[/;
/** Block syntax the page does not render: quotes, fences, numbered or "*" lists, tables, deeper headings. */
const BLOCK = /^(>|```|~~~|\d+[.)]\s|\*\s|\+\s|\||#{4,}\s)/;

function checkText(text: string, line: number): string {
  if (HTML.test(text)) throw new LegalSourceError(`raw HTML on line ${line}`);
  if (INLINE.test(text)) throw new LegalSourceError(`unsupported Markdown on line ${line}`);
  return text;
}

export function parseLegalMarkdown(source: string): LegalBlock[] {
  const blocks: LegalBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    if (list) blocks.push({ kind: 'list', items: list });
    paragraph = [];
    list = null;
  };

  source.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trim();
    if (text === '') return flush();
    if (BLOCK.test(text)) throw new LegalSourceError(`unsupported Markdown on line ${line}`);
    const heading = /^(#{1,3})\s+(.+)$/.exec(text);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', level: heading[1]!.length as 1 | 2 | 3, text: checkText(heading[2]!.trim(), line) });
      return;
    }
    const item = /^-\s+(.+)$/.exec(text);
    if (item) {
      if (paragraph.length > 0) flush();
      (list ??= []).push(checkText(item[1]!.trim(), line));
      return;
    }
    if (list) flush();
    paragraph.push(checkText(text, line));
  });
  flush();
  return blocks;
}

/** The page title: the first level-1 heading. */
export function legalTitle(blocks: readonly LegalBlock[]): string {
  const title = blocks.find((block) => block.kind === 'heading' && block.level === 1);
  if (!title || title.kind !== 'heading') throw new LegalSourceError('no level-1 heading');
  return title.text;
}
