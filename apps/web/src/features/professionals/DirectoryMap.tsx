'use client';

import { useEffect, useRef, useState } from 'react';
import type { Locale } from '../../lib/locale';
import { bboxParam } from './directory';
import { directoryEntry, loadDirectoryPage, type DirectoryEntry, type DirectorySource } from '../../components/public/directory/directory-source';
import type { DirectoryTexts } from './DirectoryResults';
import { LatestRequest } from './pager';
import { usePublicApi } from './use-pager';

type LatLng = { lat: number; lng: number };
type Bounds = { getSouthWest(): { lat(): number; lng(): number }; getNorthEast(): { lat(): number; lng(): number } };
type MapInstance = { addListener(event: 'idle', handler: () => void): unknown; getBounds(): Bounds | undefined };
type MarkerInstance = { setMap(map: null): void; addListener(event: 'click', handler: () => void): unknown };
type MapsApi = { maps: { importLibrary(name: 'maps' | 'marker'): Promise<Record<string, unknown>> } };

const SCRIPT_CALLBACK = '__aqaratiDirectoryMapsReady';
let loading: Promise<MapsApi> | null = null;

/** Loads the Maps JavaScript API once (a host the CSP allows), with the browser key. */
function loadMaps(apiKey: string): Promise<MapsApi> {
  const existing = (window as unknown as { google?: MapsApi }).google;
  if (existing?.maps?.importLibrary) return Promise.resolve(existing);
  loading ??= new Promise<MapsApi>((resolve, reject) => {
    (window as unknown as Record<string, unknown>)[SCRIPT_CALLBACK] = () => resolve((window as unknown as { google: MapsApi }).google);
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: apiKey, loading: 'async', callback: SCRIPT_CALLBACK, v: 'weekly' })}`;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('maps script failed'));
    };
    document.head.append(script);
  });
  return loading;
}

/** The middle of Oman, zoomed to show the whole country. */
const OMAN_CENTER: LatLng = { lat: 21.5, lng: 56 };
const MAP_LIMIT = 50;

/**
 * The map view of a directory (firms or the providers of a category): the entries whose pins are in the visible box
 * (the API's bbox, read again when the map stops moving; the newest answer wins), with the same entries as a list
 * below it, which is the alternative that always works. Loaded only when the visitor opens the map view.
 */
export function DirectoryMap({
  apiKey,
  locale,
  source,
  config,
  mediaOrigin,
  texts,
  fallback,
}: {
  apiKey: string;
  locale: Locale;
  source: DirectorySource;
  config: { apiBaseUrl: string | null; buildId: string };
  mediaOrigin: string | null;
  texts: DirectoryTexts;
  /** The entries to list until the map has answered (the page's results so far). */
  fallback: readonly DirectoryEntry[];
}) {
  const api = usePublicApi(config, locale);
  const box = useRef<HTMLDivElement>(null);
  const [entries, setEntries] = useState<readonly DirectoryEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [updateFailed, setUpdateFailed] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [Marker, setMarker] = useState<(new (options: object) => MarkerInstance) | null>(null);
  const [map, setMap] = useState<MapInstance | null>(null);
  const latest = useRef(new LatestRequest());
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let cancelled = false;
    (async () => {
      try {
        const google = await loadMaps(apiKey);
        const { Map } = (await google.maps.importLibrary('maps')) as { Map: new (el: HTMLElement, options: object) => MapInstance };
        const markers = (await google.maps.importLibrary('marker')) as { Marker: new (options: object) => MarkerInstance };
        if (cancelled) return;
        setMarker(() => markers.Marker);
        const created = new Map(element, { center: OMAN_CENTER, zoom: 6, minZoom: 5, zoomControl: true, streetViewControl: false, mapTypeControl: false, fullscreenControl: false, gestureHandling: 'cooperative', clickableIcons: false });
        created.addListener('idle', () => refreshRef.current());
        setMap(created);
      } catch {
        if (!cancelled) setMapFailed(true);
      }
    })();
    const requests = latest.current;
    return () => {
      cancelled = true;
      requests.cancel();
    };
  }, [apiKey]);

  // The entries in the visible box: read when the map stops moving.
  useEffect(() => {
    if (!map || !api) return;
    const requests = latest.current;
    const refresh = async () => {
      const bounds = map.getBounds();
      if (!bounds) return;
      const [south, west, north, east] = [bounds.getSouthWest().lat(), bounds.getSouthWest().lng(), bounds.getNorthEast().lat(), bounds.getNorthEast().lng()];
      const bbox = bboxParam({ west, south, east, north });
      const token = requests.begin();
      if (!bbox) {
        setEntries([]);
        return;
      }
      try {
        const page = await loadDirectoryPage(api, source, { bbox, limit: MAP_LIMIT });
        if (!requests.isCurrent(token)) return;
        setEntries(page.items.map((card) => directoryEntry(source, card, locale, mediaOrigin)));
        setMore(page.next_cursor !== null);
        setUpdateFailed(false);
      } catch {
        if (requests.isCurrent(token)) setUpdateFailed(true);
      }
    };
    refreshRef.current = () => void refresh();
    refreshRef.current();
  }, [map, api, source, locale, mediaOrigin]);

  // One marker per pin of the listed entries; a click opens the entry's page.
  useEffect(() => {
    if (!map || !Marker || !entries) return;
    const placed: MarkerInstance[] = [];
    for (const entry of entries) {
      for (const pin of entry.pins) {
        const marker = new Marker({ map, position: { lat: pin.lat, lng: pin.lng }, title: entry.item.name });
        marker.addListener('click', () => window.location.assign(entry.item.href));
        placed.push(marker);
      }
    }
    return () => placed.forEach((marker) => marker.setMap(null));
  }, [map, Marker, entries]);

  const listed = entries ?? fallback;
  return (
    <div className="directory-map">
      {mapFailed ? <p className="notice notice--error">{texts.mapError}</p> : <div ref={box} className="directory-map__canvas" role="region" aria-label={texts.mapLabel} />}
      {updateFailed ? <p role="status" className="notice notice--error">{texts.mapUpdateError}</p> : null}
      {more ? <p className="hint">{texts.mapMore}</p> : null}
      <h3>{texts.mapListTitle}</h3>
      {listed.length === 0 ? (
        <p>{texts.mapListEmpty}</p>
      ) : (
        <ul className="directory-map__list">
          {listed.map((entry) => (
            <li key={entry.id}>
              <a href={entry.item.href}>{entry.item.name}</a> <span className="directory-map__type">{entry.item.line}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
