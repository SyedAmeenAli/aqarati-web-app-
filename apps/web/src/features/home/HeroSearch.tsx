'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';

export interface HeroSearchTexts {
  label: string;
  placeholder: string;
  button: string;
  purposeLabel: string;
  all: string;
  buy: string;
  rent: string;
  locationLabel: string;
  anyLocation: string;
  filters: string;
}


/** The place picker: a button and a listbox in the page's own style (a native select cannot be styled to match). */
function PlacePicker({ places, label, anyLabel }: { places: { id: string; label: string }[]; label: string; anyLabel: string }) {
  const options = [{ id: '', label: anyLabel }, ...places];
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((option) => option.id === value) ?? options[0]!;
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const choose = (index: number) => {
    setValue(options[index]!.id);
    setOpen(false);
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setOpen(false);
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setActive(options.indexOf(current));
        setOpen(true);
      } else setActive((index) => Math.min(options.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      choose(active);
    }
  };
  return (
    <div className="hp-place" ref={root} onKeyDown={keys}>
      <input type="hidden" name="place" value={value} />
      <button
        type="button"
        className="hp-place__button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${current.label}`}
        onClick={() => {
          setActive(options.indexOf(current));
          setOpen((was) => !was);
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 10-13 0c0 5.4 6.5 11 6.5 11z" />
          <circle cx="12" cy="10" r="2.3" />
        </svg>
        <span>{current.label}</span>
        <svg className="hp-place__chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9.5l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <ul className="hp-place__list" role="listbox" id={listId} aria-label={label}>
          {options.map((option, index) => (
            <li key={option.id || 'any'} role="option" aria-selected={option.id === value} data-active={index === active || undefined} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(index)}>
              {option.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type Purpose = 'all' | 'buy' | 'rent';

/**
 * The home search: purpose, place and words in one bar. Words go to the unified search page (`/search?q=`); with no words,
 * purpose and place open the property results with those filters. Without JavaScript the words alone are submitted.
 */
export function HeroSearch({
  locale,
  texts,
  places,
  links,
  popular,
  popularLabel,
}: {
  locale: string;
  texts: HeroSearchTexts;
  places: { id: string; label: string }[];
  links: { href: string; label: string }[];
  popular: { href: string; label: string }[];
  popularLabel: string;
}) {
  const [purpose, setPurpose] = useState<Purpose>('all');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const words = String(form.get('q') ?? '').trim();
    const place = String(form.get('place') ?? '');
    let target: string;
    if (words) target = `/${locale}/search?${new URLSearchParams({ q: words })}`;
    else {
      const query = new URLSearchParams();
      if (purpose !== 'all') query.set('listing_type', purpose);
      if (place) query.set('governorate_id', place);
      target = `/${locale}/properties${query.size ? `?${query}` : ''}`;
    }
    // A full page load, as every public link: the CDN keeps whole pages per path.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(target);
  };
  const options: { value: Purpose; label: string }[] = [
    { value: 'all', label: texts.all },
    { value: 'buy', label: texts.buy },
    { value: 'rent', label: texts.rent },
  ];
  return (
    <div className="hp-panel">
      <form className="hp-search" role="search" action={`/${locale}/search`} method="get" onSubmit={submit}>
        <div className="hp-search__tabs">
          <div className="hp-search__purpose" role="radiogroup" aria-label={texts.purposeLabel}>
            {options.map(({ value, label }) => (
              <button key={value} type="button" role="radio" aria-checked={purpose === value} onClick={() => setPurpose(value)}>
                {label}
              </button>
            ))}
          </div>
          <span className="hp-search__sep" aria-hidden="true" />
          {links.map(({ href, label }) => (
            <a key={href} className="hp-search__link" href={href}>
              {label}
            </a>
          ))}
        </div>
        <div className="hp-search__row">
          <div className="hp-search__words">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m20 20-4-4" />
            </svg>
            <label className="visually-hidden" htmlFor="home-words">
              {texts.label}
            </label>
            <input id="home-words" type="search" name="q" placeholder={texts.placeholder} maxLength={100} autoComplete="off" />
          </div>
          {places.length > 0 ? <PlacePicker places={places} label={texts.locationLabel} anyLabel={texts.anyLocation} /> : null}
          <a className="hp-search__filters" href={`/${locale}/properties`} aria-label={texts.filters} title={texts.filters}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
              <circle cx="15" cy="7" r="2" />
              <circle cx="9" cy="17" r="2" />
            </svg>
          </a>
          <button type="submit" className="hp-search__go">
            {texts.button}
          </button>
        </div>
      </form>
      <p className="hp-popular">
        <span>{popularLabel}</span>
        {popular.map(({ href, label }) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </p>
    </div>
  );
}
