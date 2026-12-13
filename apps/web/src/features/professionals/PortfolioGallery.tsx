'use client';

import { plainText } from './text';
import { useRef, useState, type KeyboardEvent } from 'react';
import { formatCount } from '../../lib/format';
import { direction, type Locale } from '../../lib/locale';
import { galleryStep } from './gallery';

export interface PortfolioEntry {
  id: string;
  title: string;
  /** Place and year, already in the page's language. */
  caption: string;
  photos: { id: string; url: string; width: number; height: number }[];
}

export interface PortfolioTexts {
  /** Holds {title}. */
  open: string;
  close: string;
  /** Holds {index} and {count}. */
  photo: string;
  previous: string;
  next: string;
}

/**
 * The portfolio grid and its photo dialog. The dialog is a modal <dialog> (the rest of the page is inert, so focus
 * stays inside; Esc closes it), the arrow keys follow the reading direction, and on close focus goes back to the
 * work that opened it. Images load lazily at the size the API gave.
 */
export function PortfolioGallery({ entries, locale, texts }: { entries: PortfolioEntry[]; locale: Locale; texts: PortfolioTexts }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [shown, setShown] = useState<{ entry: number; photo: number } | null>(null);
  const entry = shown ? entries[shown.entry] : undefined;
  const count = entry?.photos.length ?? 0;
  const photo = entry && shown ? entry.photos[shown.photo] : undefined;
  const label = (n: number) => texts.photo.replace('{index}', formatCount(n + 1, locale)).replace('{count}', formatCount(count, locale));

  const open = (index: number, button: HTMLButtonElement) => {
    opener.current = button;
    setShown({ entry: index, photo: 0 });
    dialog.current?.showModal();
  };
  const move = (next: number) => setShown((current) => (current ? { ...current, photo: next } : current));
  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (!shown || count < 2) return;
    const next = galleryStep(shown.photo, count, event.key, direction(locale));
    if (next === null) return;
    event.preventDefault();
    move(next);
  };

  return (
    <>
      <ul className="portfolio">
        {entries.map((item, index) => {
          const cover = item.photos[0];
          return (
            <li key={item.id} className="portfolio__item">
              {cover ? (
                <button type="button" className="portfolio__open" aria-label={texts.open.replace('{title}', item.title)} onClick={(event) => open(index, event.currentTarget)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks */}
                  <img className="portfolio__image" src={cover.url} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />
                </button>
              ) : null}
              <p className="portfolio__title">{plainText(item.title)}</p>
              {item.caption ? <p className="portfolio__caption">{item.caption}</p> : null}
            </li>
          );
        })}
      </ul>
      <dialog
        ref={dialog}
        className="portfolio-dialog"
        aria-labelledby="portfolio-dialog-title"
        onKeyDown={onKeyDown}
        onClose={() => {
          setShown(null);
          opener.current?.focus();
        }}
      >
        {entry && photo && shown ? (
          <>
            <div className="portfolio-dialog__head">
              <h3 id="portfolio-dialog-title">{plainText(entry.title)}</h3>
              <button type="button" className="button button--secondary" onClick={() => dialog.current?.close()} autoFocus>
                {texts.close}
              </button>
            </div>
            <figure className="portfolio-dialog__figure">
              {/* eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks */}
              <img src={photo.url} alt={label(shown.photo)} width={photo.width} height={photo.height} decoding="async" />
              <figcaption>
                {entry.caption ? <span>{entry.caption} · </span> : null}
                <span aria-live="polite">{label(shown.photo)}</span>
              </figcaption>
            </figure>
            {count > 1 ? (
              <p className="portfolio-dialog__nav">
                <button type="button" className="button button--secondary" onClick={() => move((shown.photo - 1 + count) % count)}>
                  {texts.previous}
                </button>
                <button type="button" className="button button--secondary" onClick={() => move((shown.photo + 1) % count)}>
                  {texts.next}
                </button>
              </p>
            ) : null}
          </>
        ) : null}
      </dialog>
    </>
  );
}
