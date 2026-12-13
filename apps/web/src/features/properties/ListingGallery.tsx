"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { formatCount } from "../../lib/format";
import { direction, type Locale } from "../../lib/locale";
import type { GalleryImage } from "./listing";

export interface GalleryTexts {
  photos: string;
  /** Holds {index} and {count}. */
  photo: string;
  previousPhoto: string;
  nextPhoto: string;
  galleryHint: string;
}

/** A horizontal move longer than this (CSS pixels) is a swipe. */
const SWIPE_PX = 40;

/**
 * The listing photos, one at a time: previous / next buttons, the arrow keys (in reading direction: Arrow Left is
 * "next" on an Arabic page), Home / End, and a swipe on touch screens. The server HTML holds the first photo, so the
 * page shows it before this script runs, and printing always shows the first photo. Photo URLs come from the API's
 * media host only (isMediaUrl).
 */
export function ListingGallery({
  images,
  title,
  texts,
  locale,
}: {
  images: GalleryImage[];
  title: string;
  texts: GalleryTexts;
  locale: Locale;
}) {
  const rtl = direction(locale) === "rtl";
  const [index, setIndex] = useState(0);
  const start = useRef<number | null>(null);
  const count = images.length;
  const image = images[index]!;
  const label = (n: number) =>
    texts.photo
      .replace("{index}", formatCount(n + 1, locale))
      .replace("{count}", formatCount(count, locale));
  const go = (next: number) => setIndex(((next % count) + count) % count);

  // The print view shows the first photo, whichever one is on screen: rendered at once, before the print snapshot.
  useEffect(() => {
    const first = () => flushSync(() => setIndex(0));
    window.addEventListener("beforeprint", first);
    return () => window.removeEventListener("beforeprint", first);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const moves: Record<string, () => void> = {
      [forward]: () => go(index + 1),
      [back]: () => go(index - 1),
      Home: () => go(0),
      End: () => go(count - 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    start.current = event.pointerType === "mouse" ? null : event.clientX;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return;
    const moved = event.clientX - start.current;
    start.current = null;
    if (Math.abs(moved) < SWIPE_PX) return;
    // A swipe towards the start of the line shows the next photo.
    go(index + (moved < 0 !== rtl ? 1 : -1));
  };

  return (
    <section
      className="gallery"
      aria-roledescription="carousel"
      aria-label={texts.photos}
    >
      <div className="gallery__frame">
        <div
          className="gallery__stage"
          role={count > 1 ? "group" : undefined}
          tabIndex={count > 1 ? 0 : undefined}
          aria-label={
            count > 1 ? `${texts.photos}. ${texts.galleryHint}` : undefined
          }
          onKeyDown={count > 1 ? onKeyDown : undefined}
          onPointerDown={count > 1 ? onPointerDown : undefined}
          onPointerUp={count > 1 ? onPointerUp : undefined}
          onPointerCancel={() => {
            start.current = null;
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks */}
          <img
            key={image.id}
            className="gallery__image"
            src={image.src}
            srcSet={image.srcSet}
            sizes="(min-width: 1024px) 960px, 100vw"
            width={image.width}
            height={image.height}
            alt={`${title}. ${label(index)}`}
            fetchPriority={index === 0 ? "high" : undefined}
            decoding="async"
            draggable={false}
          />
        </div>
        {count > 1 ? (
          <div className="gallery__controls">
            <button
              type="button"
              className="gallery__button"
              onClick={() => go(index - 1)}
              aria-label={texts.previousPhoto}
            >
              <span aria-hidden="true">{rtl ? "›" : "‹"}</span>
            </button>
            <p className="gallery__count" role="status">
              {label(index)}
            </p>
            <button
              type="button"
              className="gallery__button"
              onClick={() => go(index + 1)}
              aria-label={texts.nextPhoto}
            >
              <span aria-hidden="true">{rtl ? "‹" : "›"}</span>
            </button>
          </div>
        ) : null}
      </div>
      {count > 1 ? (
        <ul className="gallery__thumbs" aria-label={texts.photos}>
          {images.map((thumb, n) => (
            <li key={thumb.id}>
              <button
                type="button"
                className="gallery__thumb"
                aria-label={label(n)}
                aria-current={n === index ? "true" : undefined}
                onClick={() => setIndex(n)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks */}
                <img
                  src={thumb.src}
                  alt=""
                  width={120}
                  height={90}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
