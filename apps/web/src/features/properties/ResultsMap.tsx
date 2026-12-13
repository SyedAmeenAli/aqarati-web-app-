'use client';

import { useEffect, useRef, useState } from 'react';
import type { components } from '../../api/generated/openapi';
import { locationLine, propertyHref } from '../../components/public/PropertyCard';
import { Price } from '../../components/public/Price';
import { formatCompactPrice, formatCount } from '../../lib/format';
import { Icon } from '../../components/shell/Icon';
import { representativePhoto } from '../../lib/representative';
import { plainText } from '../professionals/text';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { bboxParam } from '../professionals/directory';
import { clusterPins } from './map-clusters';

type Item = components['schemas']['PropertyListItem'];
type LatLng = { lat: number; lng: number };
type Box = { west: number; south: number; east: number; north: number };
type MapInstance = {
  addListener(event: 'idle' | 'dragstart' | 'zoom_changed', handler: () => void): unknown;
  getBounds(): { getSouthWest(): { lat(): number; lng(): number }; getNorthEast(): { lat(): number; lng(): number } } | undefined;
  getZoom(): number | undefined;
  fitBounds(bounds: Box, padding?: number): void;
  setCenter(center: LatLng): void;
  setZoom(zoom: number): void;
  setMapTypeId(id: string): void;
};
type MarkerInstance = { setMap(map: null): void; addListener(event: 'click', handler: () => void): unknown };
type MapsApi = { maps: { importLibrary(name: 'maps' | 'marker'): Promise<Record<string, unknown>> } };

const SCRIPT_CALLBACK = '__aqaratiResultsMapsReady';
const AUTH_FAILED = 'aqarati-maps-auth-failed';
let loading: Promise<MapsApi> | null = null;

/** Loads the Maps JavaScript API once (a host the CSP allows), with the browser key. */
function loadMaps(apiKey: string): Promise<MapsApi> {
  const existing = (window as unknown as { google?: MapsApi }).google;
  if (existing?.maps?.importLibrary) return Promise.resolve(existing);
  loading ??= new Promise<MapsApi>((resolve, reject) => {
    // Google calls this when it refuses the key (wrong key, referrer not allowed, billing off): the map shows the notice.
    (window as unknown as Record<string, unknown>).gm_authFailure = () => window.dispatchEvent(new Event(AUTH_FAILED));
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

const OMAN_CENTER: LatLng = { lat: 21.5, lng: 56 };
const OMAN_ZOOM = 6;
/** The map waits this long after the visitor stops moving it before it asks for the new area. */
export const MOVE_DEBOUNCE_MS = 400;

export type ResultsMapTexts = Pick<Messages['results'], 'mapLabel' | 'mapError' | 'clusterLabel' | 'selectedTitle' | 'closeSelected' | 'mapSatellite' | 'mapStandard' | 'viewDetails' | 'mapControls'>;

/** Google's SymbolPath.CIRCLE: a zero-size symbol, so a pin is only its price label. */
const NO_SYMBOL = { path: 0, scale: 0 };

/** Arabic prices are one right-to-left run inside Google's own label, so the currency and digits keep their order. */
const pinText = (text: string, locale: Locale) => (locale === 'ar' ? `\u2067${text}\u2069` : text);

/**
 * The results map: clustered pins of the listed results; a pin opens a small card, a cluster zooms in. When the
 * visitor moves the map, the visible box goes to onMove (debounced); a new box from the URL (back button, a shared
 * link) moves the map there. The list next to it is the alternative that always works.
 */
export function ResultsMap({
  apiKey,
  mapId,
  locale,
  items,
  bbox,
  onMove,
  texts,
  cardTexts,
}: {
  apiKey: string;
  mapId: string | null;
  locale: Locale;
  items: readonly Item[];
  bbox: string | undefined;
  onMove: (bbox: string) => void;
  texts: ResultsMapTexts;
  cardTexts: Messages['cards'];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapInstance | null>(null);
  const [Marker, setMarker] = useState<(new (options: object) => MarkerInstance) | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const refuse = () => setFailed(true);
    window.addEventListener(AUTH_FAILED, refuse);
    return () => window.removeEventListener(AUTH_FAILED, refuse);
  }, []);
  const [zoom, setZoom] = useState(OMAN_ZOOM);
  const [selected, setSelected] = useState<string[]>([]);
  const [satellite, setSatellite] = useState(false);
  // The next idle event follows a move made here (the start, a URL box), not by the visitor.
  const programmatic = useRef(true);
  const moved = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The box the map shows: the one it was moved to, or the last one it reported. */
  const shown = useRef<string | undefined>(undefined);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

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
        const created = new Map(element, {
          center: OMAN_CENTER,
          zoom: OMAN_ZOOM,
          minZoom: 5,
          ...(mapId ? { mapId } : {}),
          zoomControl: true,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          gestureHandling: 'cooperative',
          clickableIcons: false,
        });
        const userMove = () => {
          moved.current = true;
          clearTimeout(timer.current);
        };
        created.addListener('dragstart', userMove);
        created.addListener('zoom_changed', () => {
          if (!programmatic.current) userMove();
        });
        created.addListener('idle', () => {
          setZoom(created.getZoom() ?? OMAN_ZOOM);
          if (programmatic.current) {
            programmatic.current = false;
            return;
          }
          if (!moved.current) return;
          moved.current = false;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            const bounds = created.getBounds();
            if (!bounds) return;
            const value = bboxParam({ west: bounds.getSouthWest().lng(), south: bounds.getSouthWest().lat(), east: bounds.getNorthEast().lng(), north: bounds.getNorthEast().lat() });
            if (!value || value === shown.current) return;
            shown.current = value;
            onMoveRef.current(value);
          }, MOVE_DEBOUNCE_MS);
        });
        setMarker(() => markers.Marker);
        setMap(created);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [apiKey, mapId]);

  // A box from the URL that the map did not report itself (the back button, a shared link): the map moves there.
  useEffect(() => {
    if (!map || bbox === shown.current) return;
    shown.current = bbox;
    programmatic.current = true;
    if (bbox) {
      const [west, south, east, north] = bbox.split(',').map(Number) as [number, number, number, number];
      map.fitBounds({ west, south, east, north }, 0);
    } else {
      map.setCenter(OMAN_CENTER);
      map.setZoom(OMAN_ZOOM);
    }
  }, [map, bbox]);

  // Clustered pins of the listed results.
  useEffect(() => {
    if (!map || !Marker) return;
    const byId = new Map(items.map((item) => [item.id, item]));
    const placed: MarkerInstance[] = [];
    for (const cluster of clusterPins(items.map(({ id, point }) => ({ id, lat: point.lat, lng: point.lng })), zoom)) {
      const position = { lat: cluster.lat, lng: cluster.lng };
      const single = cluster.ids.length === 1;
      const count = formatCount(cluster.ids.length, locale);
      const only = single ? byId.get(cluster.ids[0]!)! : null;
      const active = single && selected.includes(cluster.ids[0]!);
      const marker = new Marker({
        map,
        position,
        title: only ? plainText(only.title) : texts.clusterLabel.replace('{count}', count),
        icon: NO_SYMBOL,
        zIndex: active ? 2 : 1,
        label: only
          ? { text: pinText(formatCompactPrice(only.price, locale) || count, locale), className: active ? 'aq-pin aq-pin--active' : 'aq-pin' }
          : { text: count, className: 'aq-pin aq-pin--cluster' },
      });
      marker.addListener('click', () => {
        const { north, south, east, west } = cluster.bounds;
        if (single || (north - south < 1e-6 && east - west < 1e-6)) {
          setSelected(cluster.ids);
          return;
        }
        // Zooming into a cluster is a move of the visitor: the results follow the new box.
        moved.current = true;
        map.fitBounds(cluster.bounds, 40);
      });
      placed.push(marker);
    }
    return () => placed.forEach((marker) => marker.setMap(null));
  }, [map, Marker, items, zoom, locale, texts.clusterLabel, selected]);

  const toggleSatellite = () => {
    const next = !satellite;
    setSatellite(next);
    map?.setMapTypeId(next ? 'hybrid' : 'roadmap');
  };

  const chosen = items.filter((item) => selected.includes(item.id));
  return (
    <div className="results-map">
      <div className="results-map__stage">
        {failed ? <p className="notice notice--error">{texts.mapError}</p> : <div ref={box} className="results-map__canvas" role="region" aria-label={texts.mapLabel} />}
        {!failed && map ? (
          <div className="results-map__layers" role="group" aria-label={texts.mapControls}>
            <button type="button" className="results-map__layer" aria-pressed={satellite} onClick={toggleSatellite}>
              <Icon name="globe" />
              {satellite ? texts.mapStandard : texts.mapSatellite}
            </button>
          </div>
        ) : null}
        {chosen.length > 0 ? (
          <section className="results-map__selected" aria-labelledby="results-map-selected">
            <h3 id="results-map-selected" className="visually-hidden">
              {texts.selectedTitle}
            </h3>
            <button type="button" className="results-map__close" aria-label={texts.closeSelected} onClick={() => setSelected([])}>
              <Icon name="close" />
            </button>
            <ul>
              {chosen.map((item) => (
                <li key={item.id} className="results-map__item">
                  <a className="results-map__photo" href={propertyHref(item, locale)} tabIndex={-1} aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks */}
                    <img src={item.cover_image_url ?? representativePhoto(item.property_type === 'villa' && item.listing_type === 'invest' ? 'resort' : item.property_type, item.id)} alt="" width={320} height={240} loading="lazy" decoding="async" />
                  </a>
                  <div className="results-map__info">
                    <a className="results-map__title" href={propertyHref(item, locale)}>
                      {plainText(item.title)}
                    </a>
                    <Price amount={item.price} locale={locale} className="results-map__price" />
                    <span className="results-map__place">{locationLine(item.location, locale)}</span>
                    {item.beds !== null || item.baths !== null || item.area_sqm !== null ? (
                      <ul className="results-map__facts">
                        {item.beds !== null ? (
                          <li>
                            <Icon name="bed" />
                            <span className="visually-hidden">{cardTexts.bedrooms}: </span>
                            {formatCount(item.beds, locale)}
                          </li>
                        ) : null}
                        {item.baths !== null ? (
                          <li>
                            <svg className="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M4 12h16v2.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 14.5z" />
                              <path d="M7 12V6.5A2.5 2.5 0 0 1 9.5 4 2.5 2.5 0 0 1 12 6.5M6.5 19l-1 2M17.5 19l1 2" />
                            </svg>
                            <span className="visually-hidden">{cardTexts.bathrooms}: </span>
                            {formatCount(item.baths, locale)}
                          </li>
                        ) : null}
                        {item.area_sqm !== null ? (
                          <li>
                            <Icon name="area" />
                            <span className="visually-hidden">{cardTexts.builtUp}: </span>
                            {cardTexts.sqm.replace('{count}', formatCount(item.area_sqm, locale))}
                          </li>
                        ) : null}
                      </ul>
                    ) : null}
                    <a className="button results-map__go" href={propertyHref(item, locale)}>
                      {texts.viewDetails}
                      <Icon name="arrow" />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
