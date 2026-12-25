import { describe, expect, it } from 'vitest';
import {
  applyPlaceFilters,
  collectAllTags,
  filterPlacesForRegion,
  resolveRegionForPoint,
} from '../filters';
import type { Place, RegionConfig } from '../../types/atlas';

const regions: RegionConfig[] = [
  {
    id: 'tx-all',
    state: 'Texas',
    name: 'All Texas',
    isStateOverview: true,
    center: [-96.45, 31.25],
    zoom: 5.9,
    bounds: [[-106.7, 25.8], [-93.45, 36.55]],
  },
  {
    id: 'tx-houston',
    state: 'Texas',
    name: 'Houston',
    isStateOverview: false,
    center: [-95.37, 29.76],
    zoom: 10.2,
    bounds: [[-96.05, 29.35], [-94.82, 30.22]],
  },
  {
    id: 'tx-dallas',
    state: 'Texas',
    name: 'Dallas',
    isStateOverview: false,
    center: [-96.8, 32.78],
    zoom: 10.2,
    bounds: [[-97.45, 32.48], [-96.38, 33.18]],
  },
];

const samplePlaces: Place[] = [
  {
    id: '1',
    name: 'Hermann Park',
    state: 'Texas',
    regionId: 'tx-houston',
    lat: 29.7176,
    lng: -95.3905,
    status: 'visited',
    category: 'park',
    rating: 5,
    tags: ['gardens', 'walking'],
    notes: 'Japanese garden near Museum District',
    photos: [],
    createdAt: '2025-10-05T00:00:00Z',
    updatedAt: '2025-10-05T00:00:00Z',
  },
  {
    id: '2',
    name: 'Deep Ellum',
    state: 'Texas',
    regionId: 'tx-dallas',
    lat: 32.7838,
    lng: -96.7838,
    status: 'wishlist',
    category: 'food',
    rating: 4,
    tags: ['bbq', 'murals'],
    notes: 'Live music and brisket',
    photos: [],
    createdAt: '2025-11-02T00:00:00Z',
    updatedAt: '2025-11-02T00:00:00Z',
  },
];

describe('filters', () => {
  it('shows all Texas places for All Texas overview and scopes to metro for Houston/Dallas', () => {
    expect(filterPlacesForRegion(samplePlaces, regions[0])).toHaveLength(2);
    expect(filterPlacesForRegion(samplePlaces, regions[1]).map((p) => p.id)).toEqual(['1']);
    expect(filterPlacesForRegion(samplePlaces, regions[2]).map((p) => p.id)).toEqual(['2']);
  });

  it('applies combined status, category, rating, tag, and query filters', () => {
    const res = applyPlaceFilters(samplePlaces, {
      query: 'japanese',
      status: 'visited',
      category: 'park',
      minRating: 5,
      tag: 'gardens',
    });
    expect(res.map((p) => p.id)).toEqual(['1']);
  });

  it('collects unique tags sorted by frequency then alphabetically', () => {
    expect(collectAllTags(samplePlaces)).toEqual(['bbq', 'gardens', 'murals', 'walking']);
  });

  it('resolves points clicked during All Texas overview into matching Houston/Dallas metro', () => {
    const resolvedHouston = resolveRegionForPoint(29.74, -95.39, regions, regions[0]);
    expect(resolvedHouston.id).toBe('tx-houston');

    const resolvedDallas = resolveRegionForPoint(32.78, -96.79, regions, regions[0]);
    expect(resolvedDallas.id).toBe('tx-dallas');
  });
});
