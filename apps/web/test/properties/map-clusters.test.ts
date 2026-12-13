import { describe, expect, it } from 'vitest';
import { clusterPins } from '../../src/features/properties/map-clusters';

const MUSCAT = [
  { id: 'a', lat: 23.5957, lng: 58.4085 },
  { id: 'b', lat: 23.6, lng: 58.41 },
  { id: 'c', lat: 23.59, lng: 58.4 },
];
const SALALAH = { id: 'd', lat: 17.0151, lng: 54.0924 };

describe('map pin clusters', () => {
  it('groups pins that are close at the zoom level into one cluster, in a stable order', () => {
    const clusters = clusterPins([...MUSCAT, SALALAH], 6);
    expect(clusters.map((cluster) => cluster.ids)).toEqual([['a', 'b', 'c'], ['d']]);
    const [muscat] = clusters;
    expect(muscat!.lat).toBeCloseTo(23.5952, 3);
    expect(muscat!.lng).toBeCloseTo(58.4062, 3);
    expect(muscat!.bounds).toEqual({ north: 23.6, south: 23.59, east: 58.41, west: 58.4 });
  });

  it('splits them when zoomed in', () => {
    expect(clusterPins(MUSCAT, 18).map((cluster) => cluster.ids)).toEqual([['a'], ['b'], ['c']]);
  });

  it('keeps pins on the same spot together at every zoom', () => {
    const same = [
      { id: 'x', lat: 23.5957, lng: 58.4085 },
      { id: 'y', lat: 23.5957, lng: 58.4085 },
    ];
    expect(clusterPins(same, 21).map((cluster) => cluster.ids)).toEqual([['x', 'y']]);
  });

  it('gives no cluster for no pins', () => {
    expect(clusterPins([], 6)).toEqual([]);
  });
});
