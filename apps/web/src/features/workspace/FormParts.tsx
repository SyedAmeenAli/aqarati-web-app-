'use client';

import { useEffect, useRef, useState } from 'react';
import { fieldId } from '../onboarding/Field';
import { loadMaps } from '../properties/ListingMap';
import type { Locale } from '../../lib/locale';
import { placeName, type Governorate } from './parts';
import { mapStart, MUSCAT, pinOf, pinProblem } from './profile/model';

// Form pieces of the business pages: a select with its label and error, the governorate / wilayat / area of a place
// (public reference data), and an office or project pin typed as degrees, with a map to click when the server has a
// browser Maps key.

type Option = { id: string; label: string };

export function Select({ name, label, value, options, empty, error, disabled, onChange }: { name: string; label: string; value: string; options: Option[]; empty: string; error?: string; disabled?: boolean; onChange: (value: string) => void }) {
  const id = fieldId(name);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => onChange(event.target.value)}>
        <option value="">{empty}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}

type PlaceTexts = { governorate: string; wilayat: string; area: string; choose: string; areaNone: string };
type Place = { governorate_id: string; wilayat_id: string; area_id: string };

/** Governorate, then wilayat, then the optional area: choosing one clears the ones below it. */
export function PlaceSelects({ prefix, tree, locale, texts, value, errors, disabled, onChange }: { prefix: string; tree: Governorate[]; locale: Locale; texts: PlaceTexts; value: Place; errors: { governorate_id?: string; wilayat_id?: string }; disabled?: boolean; onChange: (place: Place) => void }) {
  const wilayats = tree.find((governorate) => governorate.id === value.governorate_id)?.wilayats ?? [];
  const areas = wilayats.find((wilayat) => wilayat.id === value.wilayat_id)?.areas ?? [];
  const options = (places: { id: string; name_en: string; name_ar: string }[]) => places.map((place) => ({ id: place.id, label: placeName(place, locale) }));
  return (
    <>
      <Select name={`${prefix}.governorate`} label={texts.governorate} value={value.governorate_id} options={options(tree)} empty={texts.choose} error={errors.governorate_id} disabled={disabled} onChange={(id) => onChange({ governorate_id: id, wilayat_id: '', area_id: '' })} />
      <Select
        name={`${prefix}.wilayat_id`}
        label={texts.wilayat}
        value={value.wilayat_id}
        options={options(wilayats)}
        empty={texts.choose}
        error={errors.wilayat_id}
        disabled={disabled}
        onChange={(id) => onChange({ ...value, wilayat_id: id, area_id: '' })}
      />
      <Select name={`${prefix}.area_id`} label={texts.area} value={value.area_id} options={options(areas)} empty={texts.areaNone} disabled={disabled} onChange={(id) => onChange({ ...value, area_id: id })} />
    </>
  );
}

type PinTexts = { lat: string; lng: string; mapLabel: string; mapHint: string };

/** A pin as degrees; with a Maps key, a map where a click moves the pin (the typed values stay the source). */
export function PinFields({ prefix, mapsKey, texts, lat, lng, error, disabled, onChange }: { prefix: string; mapsKey: string | null; texts: PinTexts; lat: string; lng: string; error?: string; disabled?: boolean; onChange: (lat: string, lng: string) => void }) {
  const errorId = `${fieldId(prefix)}-error`;
  const input = (name: 'lat' | 'lng', value: string) => (
    <div className="field">
      <label htmlFor={fieldId(`${prefix}.${name}`)}>{texts[name]}</label>
      <input
        id={fieldId(`${prefix}.${name}`)}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => (name === 'lat' ? onChange(event.target.value, lng) : onChange(lat, event.target.value))}
      />
    </div>
  );
  return (
    <>
      {input('lat', lat)}
      {input('lng', lng)}
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
      {mapsKey && !disabled && <PinMap apiKey={mapsKey} label={texts.mapLabel} hint={texts.mapHint} lat={lat} lng={lng} onPick={(point) => onChange(point.lat.toFixed(6), point.lng.toFixed(6))} />}
    </>
  );
}

type Clicked = { latLng: { lat(): number; lng(): number } | null };
type MapLike = { addListener(event: 'click', handler: (event: Clicked) => void): void; panTo(point: { lat: number; lng: number }): void };
type MarkerLike = { setPosition(point: { lat: number; lng: number }): void; setMap(map: MapLike | null): void };

/**
 * The map opens on the saved or typed pin (else on Muscat, zoomed out); its marker follows a valid typed pin and the
 * map pans to it. A click moves the marker and sends the point to the fields.
 */
function PinMap({ apiKey, label, hint, lat, lng, onPick }: { apiKey: string; label: string; hint: string; lat: string; lng: string; onPick: (point: { lat: number; lng: number }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  const start = useRef(mapStart(lat, lng));
  const marker = useRef<MarkerLike | null>(null);
  const map = useRef<MapLike | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    if (pinProblem(lat, lng) !== null) return;
    start.current = pinOf(lat, lng);
    marker.current?.setPosition(start.current);
    map.current?.panTo(start.current);
  }, [lat, lng]);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let cancelled = false;
    void (async () => {
      try {
        const google = await loadMaps(apiKey);
        const { Map } = (await google.maps.importLibrary('maps')) as { Map: new (el: HTMLElement, options: object) => MapLike };
        const { Marker } = (await google.maps.importLibrary('marker')) as { Marker: new (options: object) => MarkerLike };
        if (cancelled) return;
        const center = start.current;
        // mapStart answers MUSCAT itself only when there is no valid pin (a pin on the same spot is another object).
        const saved = center !== MUSCAT;
        const shown = new Map(element, { center, zoom: saved ? 15 : 11, clickableIcons: false, gestureHandling: 'cooperative' });
        const pin = new Marker({ map: shown, position: center });
        map.current = shown;
        marker.current = pin;
        shown.addListener('click', (event) => {
          if (!event.latLng) return;
          const clicked = { lat: event.latLng.lat(), lng: event.latLng.lng() };
          pin.setPosition(clicked);
          pick.current(clicked);
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      marker.current?.setMap(null);
      marker.current = null;
      map.current = null;
    };
  }, [apiKey]);
  if (failed) return null;
  return (
    <>
      <p className="hint">{hint}</p>
      <div ref={box} className="listing-map" role="region" aria-label={label} />
    </>
  );
}
