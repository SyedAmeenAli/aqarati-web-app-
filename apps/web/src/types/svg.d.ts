// SVG files imported by a component are emitted by Next.js under /_next/static/media: the import gives their URL
// and size (the About pages' illustrations, src/features/about/illustrations).
declare module '*.svg' {
  const image: { src: string; width: number; height: number };
  export default image;
}
