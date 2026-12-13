'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent, type KeyboardEvent } from 'react';

export interface FilterOption {
  id: string;
  label: string;
  /** A shorter text for a chip. */
  chip?: string;
}

/**
 * One filter choice. The server HTML (and without JavaScript) is a plain labelled <select>; once the script runs the
 * select stays in the form, hidden from the eye but still the field that is submitted, and the choice is made through
 * either a dropdown with a styled list ("menu") or a row of chips ("chips"). Both keep the select's value in step.
 */
export function FilterSelect({
  id,
  name,
  label,
  anyLabel,
  options,
  defaultValue,
  variant = 'menu',
}: {
  id: string;
  name: string;
  label: string;
  anyLabel: string;
  options: FilterOption[];
  defaultValue: string;
  variant?: 'menu' | 'chips';
}) {
  const select = useRef<HTMLSelectElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const labelId = useId();
  // False in the server HTML and while hydrating, true once the script runs.
  const enhanced = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const all = [{ id: '', label: anyLabel }, ...options];
  const current = all.find((option) => option.id === value) ?? all[0]!;

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const choose = (next: string) => {
    setValue(next);
    if (select.current) select.current.value = next;
    setOpen(false);
  };
  const onNativeChange = (event: ChangeEvent<HTMLSelectElement>) => setValue(event.target.value);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = all.length - 1;
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(all[active]!.id);
      else {
        setActive(Math.max(0, all.findIndex((option) => option.id === value)));
        setOpen(true);
      }
      return;
    }
    const step: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in step || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!open) {
        setActive(Math.max(0, all.findIndex((option) => option.id === value)));
        setOpen(true);
        return;
      }
      setActive((index) => (event.key === 'Home' ? 0 : event.key === 'End' ? last : Math.min(last, Math.max(0, index + step[event.key]!))));
      return;
    }
    // Type-ahead: the next option that starts with the typed letter.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      const from = open ? active : all.findIndex((option) => option.id === value);
      const found = [...all.slice(from + 1), ...all.slice(0, from + 1)].find((option) => option.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (found) {
        setActive(all.indexOf(found));
        if (!open) choose(found.id);
      }
    }
  };

  return (
    <div ref={root} className={`field fselect fselect--${variant}`} data-enhanced={enhanced || undefined}>
      <label id={labelId} htmlFor={id}>
        {label}
      </label>
      <select ref={select} id={id} name={name} defaultValue={defaultValue} onChange={onNativeChange} className={enhanced ? 'fselect__native' : undefined} tabIndex={enhanced ? -1 : undefined}>
        <option value="">{anyLabel}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {enhanced && variant === 'chips' ? (
        <div className="fselect__chips" role="radiogroup" aria-labelledby={labelId}>
          {all.map((option) => (
            <button key={option.id || 'any'} type="button" role="radio" aria-checked={option.id === value} className="fselect__chip" onClick={() => choose(option.id)}>
              {option.chip ?? option.label}
            </button>
          ))}
        </div>
      ) : null}
      {enhanced && variant === 'menu' ? (
        <div className="fselect__menu">
          <button
            type="button"
            className="fselect__button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-labelledby={`${labelId} ${id}-value`}
            data-set={value !== '' || undefined}
            onClick={() => {
              setActive(Math.max(0, all.findIndex((option) => option.id === value)));
              setOpen(!open);
            }}
            onKeyDown={onKeyDown}
          >
            <span id={`${id}-value`} className="fselect__value">
              {current.label}
            </span>
            <svg className="fselect__chevron" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </button>
          {open ? (
            <ul ref={list} className="fselect__list" role="listbox" aria-labelledby={labelId}>
              {all.map((option, index) => (
                <li
                  key={option.id || 'any'}
                  role="option"
                  aria-selected={option.id === value}
                  data-active={index === active || undefined}
                  onPointerEnter={() => setActive(index)}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => choose(option.id)}
                >
                  <span>{option.label}</span>
                  {option.id === value ? (
                    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m4 10.5 4 4 8-9" />
                    </svg>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
