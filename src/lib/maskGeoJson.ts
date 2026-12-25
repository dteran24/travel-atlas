import type { BoundsTuple, LngLatTuple, RegionConfig } from '../types/atlas';

const WORLD_OUTER_RING: LngLatTuple[] = [
  [-179.9, -85],
  [179.9, -85],
  [179.9, 85],
  [-179.9, 85],
  [-179.9, -85],
];

export function validateBounds(bounds: BoundsTuple): boolean {
  const [[swLng, swLat], [neLng, neLat]] = bounds;
  if (![swLng, swLat, neLng, neLat].every(Number.isFinite)) return false;
  if (swLng < -180 || neLng > 180 || swLat < -85 || neLat > 85) return false;
  return swLng < neLng && swLat < neLat;
}

export function ensureClosedRing(ring: LngLatTuple[]): LngLatTuple[] {
  if (ring.length === 0) return [];
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) {
    return ring;
  }
  return [...ring, [first[0], first[1]]];
}

export function boundsToPolygonRing(bounds: BoundsTuple): LngLatTuple[] {
  const [[swLng, swLat], [neLng, neLat]] = bounds;
  return [
    [swLng, swLat],
    [neLng, swLat],
    [neLng, neLat],
    [swLng, neLat],
    [swLng, swLat],
  ];
}

export function getRegionRing(region: RegionConfig): LngLatTuple[] {
  if (region.polygon && region.polygon.length >= 4) {
    return ensureClosedRing(region.polygon);
  }
  return boundsToPolygonRing(region.bounds);
}

/**
 * Builds an inverted polygon GeoJSON feature covering the world with a cutout
 * for the active state/region, creating a soft dimmed editorial focus mask.
 */
export function buildInvertedMaskFeature(region: RegionConfig) {
  const hole = getRegionRing(region);
  return {
    type: 'Feature' as const,
    properties: { regionId: region.id },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [WORLD_OUTER_RING, hole],
    },
  };
}

export function buildOutlineFeature(region: RegionConfig) {
  const ring = getRegionRing(region);
  return {
    type: 'Feature' as const,
    properties: { regionId: region.id },
    geometry: {
      type: 'LineString' as const,
      coordinates: ring,
    },
  };
}

export function expandBoundsForPanning(bounds: BoundsTuple, padRatio = 0.35): BoundsTuple {
  const [[swLng, swLat], [neLng, neLat]] = bounds;
  const lngSpan = neLng - swLng;
  const latSpan = neLat - swLat;
  const padLng = Math.max(0.15, lngSpan * padRatio);
  const padLat = Math.max(0.12, latSpan * padRatio);
  return [
    [Math.max(-179.5, swLng - padLng), Math.max(-84, swLat - padLat)],
    [Math.min(179.5, neLng + padLng), Math.min(84, neLat + padLat)],
  ];
}
