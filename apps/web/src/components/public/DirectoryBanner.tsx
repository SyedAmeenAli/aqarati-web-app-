/** The heading of a directory page over a photograph: title and lead on a dark fade, the photograph decorative. */
export function DirectoryBanner({ title, lead, photo }: { title: string; lead: string; photo: string }) {
  return (
    <header className="directory-banner">
      {/* eslint-disable-next-line @next/next/no-img-element -- local brand photograph; next/image adds an inline style the CSP blocks */}
      <img className="directory-banner__photo" src={`/brand/photos/${photo}.webp`} alt="" width={1600} height={600} decoding="async" fetchPriority="high" />
      <div className="directory-banner__text">
        <h1>{title}</h1>
        <p className="directory__lead">{lead}</p>
      </div>
    </header>
  );
}
