import type { Place, PlaceFilters, RegionConfig } from '../types/atlas';

export function filterPlacesForRegion(places: Place[], region: RegionConfig): Place[] {
  if (region.isStateOverview) {
    return places.filter((p) => p.state.toLowerCase() === region.state.toLowerCase());
  }
  return places.filter((p) => p.regionId === region.id);
}

export function applyPlaceFilters(places: Place[], filters: PlaceFilters): Place[] {
  const q = filters.query.trim().toLowerCase();
  const tag = filters.tag.trim().toLowerCase();

  return places.filter((place) => {
    if (filters.status !== 'all' && place.status !== filters.status) {
      return false;
    }
    if (filters.category !== 'all' && place.category !== filters.category) {
      return false;
    }
    if (filters.minRating > 0 && (place.rating ?? 0) < filters.minRating) {
      return false;
    }
    if (tag && !place.tags.some((t) => t.toLowerCase() === tag)) {
      return false;
    }
    if (q) {
      const haystack = [
        place.name,
        place.notes,
        place.address ?? '',
        place.tags.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function collectAllTags(places: Place[]): string[] {
  const counts = new Map<string, number>();
  for (const place of places) {
    for (const raw of place.tags) {
      const tag = raw.trim().toLowerCase();
      if (!tag) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);
}

export function resolveRegionForPoint(
  lat: number,
  lng: number,
  regions: RegionConfig[],
  activeRegion: RegionConfig
): RegionConfig {
  // If user is already inside a specific metro region, assign to it
  if (!activeRegion.isStateOverview) {
    return activeRegion;
  }
  // When in State Overview, match the point against child metro regions in that state
  const stateChildren = regions.filter(
    (r) => !r.isStateOverview && r.state.toLowerCase() === activeRegion.state.toLowerCase()
  );
  for (const child of stateChildren) {
    const [[swLng, swLat], [neLng, neLat]] = child.bounds;
    if (lng >= swLng && lng <= neLng && lat >= swLat && lat <= neLat) {
      return child;
    }
  }
  return activeRegion;
}
