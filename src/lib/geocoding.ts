import type { BoundsTuple } from '../types/atlas';

export interface GeocodingResult {
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
  boundingBox?: BoundsTuple;
}

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';

export function buildSearchUrl(query: string, bounds?: BoundsTuple): string {
  const params = new URLSearchParams({
    q: query.trim(),
    format: 'jsonv2',
    limit: '6',
    addressdetails: '1',
  });

  if (bounds) {
    const [[swLng, swLat], [neLng, neLat]] = bounds;
    // Nominatim viewbox order: left,top,right,bottom (minLng,maxLat,maxLng,minLat)
    params.set('viewbox', `${swLng},${neLat},${neLng},${swLat}`);
    params.set('bounded', '1');
  }

  return `${NOMINATIM_BASE}/search?${params.toString()}`;
}

export async function searchPlaces(
  query: string,
  bounds?: BoundsTuple,
  signal?: AbortSignal
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  try {
    const url = buildSearchUrl(trimmed, bounds);
    const response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return [];
    const data = (await response.json()) as Array<{
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
      boundingbox?: [string, string, string, string];
    }>;

    return data
      .map((item) => {
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        let boundingBox: BoundsTuple | undefined;
        if (item.boundingbox && item.boundingbox.length === 4) {
          const [south, north, west, east] = item.boundingbox.map(Number.parseFloat);
          if ([south, north, west, east].every(Number.isFinite) && west < east && south < north) {
            boundingBox = [
              [west, south],
              [east, north],
            ];
          }
        }
        return {
          displayName: item.display_name,
          shortName: item.name || item.display_name.split(',')[0].trim(),
          lat,
          lng,
          boundingBox,
        };
      })
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
  } catch {
    // Graceful fallback when offline, aborted, or rate-limited
    return [];
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | undefined> {
  try {
    const params = new URLSearchParams({
      lat: lat.toFixed(6),
      lon: lng.toFixed(6),
      format: 'jsonv2',
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const response = await fetch(`${NOMINATIM_BASE}/reverse?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!response.ok) return undefined;
    const data = (await response.json()) as { display_name?: string };
    return data.display_name;
  } catch {
    return undefined;
  }
}
