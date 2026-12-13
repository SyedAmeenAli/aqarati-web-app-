'use client';

import { useEffect, useRef, useState } from 'react';

type LatLng = { lat: number; lng: number };
export type MapsApi = {
  maps: {
    importLibrary(name: 'maps' | 'marker'): Promise<Record<string, unknown>>;
  };
};

const SCRIPT_ID = 'aqarati-maps-js';
let loading: Promise<MapsApi> | null = null;

/** Loads the Maps JavaScript API once (a host the CSP allows), with the browser key. */
export function loadMaps(apiKey: string): Promise<MapsApi> {
  loading ??= new Promise<MapsApi>((resolve, reject) => {
    const callback = '__aqaratiMapsReady';
    (window as unknown as Record<string, unknown>)[callback] = () => resolve((window as unknown as { google: MapsApi }).google);
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: apiKey, loading: 'async', callback, v: 'weekly' })}`;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('maps script failed'));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * The listing's pin on a small map, loaded only when the map area comes into view (the Maps script is large).
 * Rendered only when the server has a browser Maps key; the place is always written as text above it.
 */
export function ListingMap({ apiKey, point, label, errorText }: { apiKey: string; point: LatLng; label: string; errorText: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    let cancelled = false;
    const show = async () => {
      try {
        const google = await loadMaps(apiKey);
        const { Map } = (await google.maps.importLibrary('maps')) as { Map: new (el: HTMLElement, options: object) => unknown };
        const { Marker } = (await google.maps.importLibrary('marker')) as { Marker: new (options: object) => unknown };
        if (cancelled) return;
        const map = new Map(element, { center: point, zoom: 15, disableDefaultUI: true, gestureHandling: 'cooperative', clickableIcons: false });
        new Marker({ map, position: point, title: label });
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void show();
      }
    });
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [apiKey, point, label]);

  return failed ? (
    <p className="listing-map__error">{errorText}</p>
  ) : (
    <div ref={box} className="listing-map" role="region" aria-label={label} />
  );
}
