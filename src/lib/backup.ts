import type { AtlasBackup, Place, PlaceCategory, RegionConfig } from '../types/atlas';

const VALID_CATEGORIES = new Set<PlaceCategory>([
  'food',
  'park',
  'landmark',
  'museum',
  'nightlife',
  'shopping',
  'other',
]);

export interface BackupParseResult {
  ok: true;
  places: Place[];
  customRegions: RegionConfig[];
}

export interface BackupParseError {
  ok: false;
  error: string;
}

function isValidPlace(item: unknown): item is Place {
  if (!item || typeof item !== 'object') return false;
  const p = item as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.trim().length > 0 &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    typeof p.state === 'string' &&
    typeof p.regionId === 'string' &&
    typeof p.lat === 'number' &&
    Number.isFinite(p.lat) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    typeof p.lng === 'number' &&
    Number.isFinite(p.lng) &&
    p.lng >= -180 &&
    p.lng <= 180 &&
    (p.status === 'visited' || p.status === 'wishlist') &&
    typeof p.category === 'string' &&
    VALID_CATEGORIES.has(p.category as PlaceCategory)
  );
}

function normalizePlace(raw: Place): Place {
  const now = new Date().toISOString();
  return {
    ...raw,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  };
}

function isValidRegion(item: unknown): item is RegionConfig {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    typeof r.state !== 'string' ||
    typeof r.name !== 'string' ||
    !Array.isArray(r.center) ||
    r.center.length !== 2 ||
    !Array.isArray(r.bounds) ||
    r.bounds.length !== 2
  ) {
    return false;
  }
  const [[swLng, swLat], [neLng, neLat]] = r.bounds as [[number, number], [number, number]];
  return (
    Number.isFinite(swLng) &&
    Number.isFinite(swLat) &&
    Number.isFinite(neLng) &&
    Number.isFinite(neLat) &&
    swLng < neLng &&
    swLat < neLat
  );
}

/**
 * Parses either a full AtlasBackup JSON object or a raw Place[] array (like public/places.json).
 */
export function parseBackupJson(rawText: string): BackupParseResult | BackupParseError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please select a valid Travel Atlas JSON backup.' };
  }

  // Support importing a plain Place[] array (e.g. places.json)
  if (Array.isArray(parsed)) {
    const valid = parsed.filter(isValidPlace).map(normalizePlace);
    if (parsed.length > 0 && valid.length === 0) {
      return { ok: false, error: 'No valid places found in this JSON array.' };
    }
    return { ok: true, places: valid, customRegions: [] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup file must be a JSON object or an array of places.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.places)) {
    return { ok: false, error: 'Backup JSON is missing a valid "places" array.' };
  }

  const validPlaces = obj.places.filter(isValidPlace).map(normalizePlace);
  if (obj.places.length > 0 && validPlaces.length === 0) {
    return { ok: false, error: 'None of the entries in "places" match the Travel Atlas schema.' };
  }

  const customRegions = Array.isArray(obj.customRegions)
    ? obj.customRegions.filter(isValidRegion)
    : [];

  return { ok: true, places: validPlaces, customRegions };
}

export function downloadBackupJson(backup: AtlasBackup, filename?: string): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const name = filename ?? `travel-atlas-backup-${dateStamp}.json`;
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
