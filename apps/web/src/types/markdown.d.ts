// Markdown files are imported as their text (next.config.ts, Turbopack type 'raw'): the legal texts.
declare module '*.md' {
  const text: string;
  export default text;
}
