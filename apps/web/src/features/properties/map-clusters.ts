// Map pins grouped by screen distance: at a zoom level, pins within the same square of CELL_PX pixels (Web Mercator,
// 256 px tiles) are one cluster. Pins on the same spot stay one cluster at any zoom.

export interface Pin {
  id: string;
  lat: number;
  lng: number;
}

export interface Cluster {
  ids: string[];
  /** The mean position of the cluster's pins. */
  lat: number;
  lng: number;
  bounds: { north: number; south: number; east: number; west: number };
}

const CELL_PX = 60;

function worldPixels(pin: Pin, zoom: number): [number, number] {
  const scale = 256 * 2 ** zoom;
  const sin = Math.min(Math.max(Math.sin((pin.lat * Math.PI) / 180), -0.9999), 0.9999);
  return [((pin.lng + 180) / 360) * scale, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale];
}

export function clusterPins(pins: readonly Pin[], zoom: number): Cluster[] {
  const cells = new Map<string, Pin[]>();
  for (const pin of pins) {
    const [x, y] = worldPixels(pin, zoom);
    const key = `${Math.floor(x / CELL_PX)}:${Math.floor(y / CELL_PX)}`;
    cells.set(key, [...(cells.get(key) ?? []), pin]);
  }
  return [...cells.values()].map((group) => {
    const lats = group.map((pin) => pin.lat);
    const lngs = group.map((pin) => pin.lng);
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    return {
      ids: group.map((pin) => pin.id),
      lat: mean(lats),
      lng: mean(lngs),
      bounds: { north: Math.max(...lats), south: Math.min(...lats), east: Math.max(...lngs), west: Math.min(...lngs) },
    };
  });
}
