'use client';

import { useState, type DragEvent } from 'react';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import type { UploadItem } from './upload-queue';

/** Arabic-Indic digits in Arabic, as the rest of the page. */
export const formatNumber = (value: number, locale: Locale) => new Intl.NumberFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en').format(value);

/** A calendar date (YYYY-MM-DD) in the page's language and digits. */
export function formatDate(date: string, locale: Locale): string {
  const time = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(time)) return date;
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-OM-u-nu-arab' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(time);
}

/** Today as YYYY-MM-DD (the earliest expiry date offered). */
const today = () => new Date().toISOString().slice(0, 10);

export interface UploaderProps {
  /** Unique on the page: the ids of the input, the date and the messages derive from it. */
  id: string;
  /** The document's name, read by screen readers with the file button. */
  name: string;
  /** The state of the stored document, for the "cannot be replaced" message. */
  currentState?: string | null;
  item: UploadItem<unknown>;
  texts: Messages['documents'];
  locale: Locale;
  /** A file is already stored for this slot: the button says Replace. */
  replace: boolean;
  /** Expiry-tracked types: the date is asked before the file. */
  expiry?: { value: string; onChange(value: string): void } | null;
  onFile(file: File): void;
  onRetry(): void;
}

/**
 * One document slot: a drop zone with a file picker (PDF, JPEG, PNG; 10 MB), its progress, its message and its own
 * Retry. Reused by the listing (T327) and organisation (T328) forms. The file goes to onFile only; nothing here
 * keeps it, and nothing is ever written to browser storage.
 */
export function Uploader({ id, name, currentState, item, texts: t, locale, replace, expiry, onFile, onRetry }: UploaderProps) {
  const [over, setOver] = useState(false);
  const busy = item.status === 'uploading' || item.status === 'processing';
  const needsDate = Boolean(expiry && !expiry.value);
  const inputId = `${id}-file`;
  const messageId = `${id}-message`;
  const hintId = `${id}-hint`;

  const take = (files: FileList | null | undefined) => {
    const file = files?.[0];
    if (file && !busy) onFile(file);
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer?.files);
  };
  const allowDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    setOver(true);
  };

  const percent = (step: number) => t.progress.replace('{percent}', formatNumber(Math.floor((item.status === 'uploading' ? item.progress : 0) * (100 / step)) * step, locale));
  const progressText =
    item.status === 'processing' ? t.processing : item.status === 'uploading' ? (item.retrying && item.progress === 0 ? t.retrying : percent(1)) : null;
  // Screen readers hear the progress in quarters, not every percent.
  const spokenProgress = item.status === 'uploading' && !(item.retrying && item.progress === 0) ? percent(25) : progressText;
  const error =
    item.status === 'failed' || item.status === 'refused'
      ? item.error === 'notReplaceable' && currentState === 'approved'
        ? t.errors.notReplaceableApproved
        : item.error === 'notReplaceable' && currentState === 'pending_review'
          ? t.errors.notReplaceableUnderReview
          : t.errors[item.error]
      : null;

  return (
    <div className="uploader">
      {expiry && (
        <div className="field">
          <label htmlFor={`${id}-expiry`}>{t.expiry}</label>
          <input
            id={`${id}-expiry`}
            type="date"
            dir="ltr"
            min={today()}
            value={expiry.value}
            disabled={busy}
            aria-describedby={needsDate ? `${id}-expiry-hint` : undefined}
            onChange={(event) => expiry.onChange(event.target.value)}
          />
          {needsDate && (
            <p id={`${id}-expiry-hint`} className="hint">
              {t.expiryHint}
            </p>
          )}
        </div>
      )}
      <div
        className={over ? 'drop-zone drop-zone--over' : 'drop-zone'}
        onDragEnter={allowDrop}
        onDragOver={allowDrop}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <span>{t.drop}</span>{' '}
        <label htmlFor={inputId} className={busy || needsDate ? 'button button--secondary button--off' : 'button button--secondary'}>
          {replace ? t.replace : t.choose}
          <span className="visually-hidden">{` (${name})`}</span>
        </label>
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          disabled={busy || needsDate}
          aria-describedby={`${hintId} ${messageId}`}
          onChange={(event) => {
            take(event.target.files);
            // The same file can be chosen again; the input keeps no file.
            event.target.value = '';
          }}
        />
        <p id={hintId} className="hint drop-zone__hint">
          {t.hint}
        </p>
      </div>
      {busy && (
        <progress className="upload-progress" max={100} value={item.status === 'uploading' ? Math.round(item.progress * 100) : undefined} aria-label={t.progressLabel} />
      )}
      {progressText && (
        <p className="upload-message" aria-hidden="true">
          {progressText}
        </p>
      )}
      <div id={messageId} role="status" className="upload-message">
        {spokenProgress && <p className="visually-hidden">{spokenProgress}</p>}
        {error && <p className="field__error">{error}</p>}
      </div>
      {item.status === 'failed' && (
        <button type="button" className="button" onClick={onRetry}>
          {t.retry}
        </button>
      )}
    </div>
  );
}
