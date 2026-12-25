import type { Place, PlaceCategory, PlaceStatus, RegionConfig } from '../types/atlas';

export type GoogleSourceFormat = 'timeline-modern' | 'timeline-legacy' | 'takeout-geojson' | 'takeout-csv';

export interface ImportCandidate {
  tempId: string;
  name: string;
  lat: number | null;
  lng: number | null;
  address?: string;
  status: PlaceStatus;
  category: PlaceCategory;
  visitDate?: string;
  notes: string;
  tags: string[];
  regionId: string | null;
  state: string | null;
  matchedRegionName: string | null;
  isHomeOrWork?: boolean;
  visitCount?: number;
  needsGeocoding: boolean;
  needsNameLookup: boolean;
  sourceUrl?: string;
}

export interface GoogleImportParseResult {
  ok: true;
  format: GoogleSourceFormat;
  candidates: ImportCandidate[];
  totalRawCount: number;
}

export interface GoogleImportParseError {
  ok: false;
  error: string;
}

/** Parses strings like "29.7372°, -95.3986°" or "geo:29.7372,-95.3986" */
export function parseLatLngString(raw: unknown): { lat: number; lng: number } | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/^geo:/i, '').replace(/°/g, '').trim();
  const parts = cleaned.split(',').map((s) => Number.parseFloat(s.trim()));
  if (parts.length !== 2) return null;
  const [lat, lng] = parts;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/** Extracts @lat,lng or q=lat,lng from a Google Maps URL if present */
export function extractCoordsFromGoogleUrl(url: string): { lat: number; lng: number } | null {
  if (!url) return null;
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = Number.parseFloat(atMatch[1]);
    const lng = Number.parseFloat(atMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  const qMatch = url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) {
    const lat = Number.parseFloat(qMatch[1]);
    const lng = Number.parseFloat(qMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return null;
}

/** Matches a lat/lng to the most specific region (preferring metro over state overview) */
export function matchRegionForCoords(
  lat: number,
  lng: number,
  regions: RegionConfig[]
): RegionConfig | null {
  const ordered = [
    ...regions.filter((r) => !r.isStateOverview),
    ...regions.filter((r) => r.isStateOverview),
  ];
  for (const region of ordered) {
    const [[swLng, swLat], [neLng, neLat]] = region.bounds;
    if (lng >= swLng && lng <= neLng && lat >= swLat && lat <= neLat) {
      return region;
    }
  }
  return null;
}

function toIsoDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const match = raw.match(/^\d{4}-\d{2}-\d{2}/);
  if (match) return match[0];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().slice(0, 10);
}

function guessCategory(name: string, notes: string): PlaceCategory {
  const text = `${name} ${notes}`.toLowerCase();
  if (/(park|garden|trail|lake|bayou|beach|nature|arboretum|preserve)/.test(text)) return 'park';
  if (/(museum|gallery|art|chapel|theater|theatre|symphony|opera)/.test(text)) return 'museum';
  if (/(cafe|coffee|bakery|bbq|barbecue|taco|pizza|restaurant|kitchen|grill|bistro|diner|ramen|sushi|steak|food|brewery|pie)/.test(text)) {
    return 'food';
  }
  if (/(bar|pub|club|lounge|music|live|cocktail|wine)/.test(text)) return 'nightlife';
  if (/(shop|store|book|market|mall|boutique|vintage|record)/.test(text)) return 'shopping';
  if (/(center|tower|monument|bridge|plaza|historic|capitol|memorial|stadium|district)/.test(text)) {
    return 'landmark';
  }
  return 'other';
}

/** Minimal RFC-4180 CSV parser supporting quoted commas and escaped double quotes */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) {
      rows.push(row);
    }
  }
  return rows;
}

function parseTakeoutCsv(
  rawText: string,
  filename: string,
  regions: RegionConfig[]
): GoogleImportParseResult | GoogleImportParseError {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) {
    return { ok: false, error: 'CSV file appears empty or has no data rows.' };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const titleIdx = headers.findIndex((h) => h === 'title' || h === 'name');
  if (titleIdx === -1) {
    return {
      ok: false,
      error: 'Could not find a "Title" column. Make sure this is a Google Takeout Saved list CSV.',
    };
  }
  const noteIdx = headers.findIndex((h) => h === 'note' || h === 'notes');
  const urlIdx = headers.findIndex((h) => h === 'url' || h === 'link');
  const tagsIdx = headers.findIndex((h) => h === 'tags');
  const commentIdx = headers.findIndex((h) => h === 'comment');

  const lowerFile = filename.toLowerCase();
  const defaultStatus: PlaceStatus =
    lowerFile.includes('want') || lowerFile.includes('wish') || lowerFile.includes('plan')
      ? 'wishlist'
      : 'visited';
  const listTag = filename
    .replace(/\.csv$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const candidates: ImportCandidate[] = [];
  const dataRows = rows.slice(1);

  for (let i = 0; i < dataRows.length; i++) {
    const cols = dataRows[i];
    const title = (cols[titleIdx] ?? '').trim();
    if (!title) continue;

    const note = [noteIdx >= 0 ? cols[noteIdx] : '', commentIdx >= 0 ? cols[commentIdx] : '']
      .map((s) => (s ?? '').trim())
      .filter(Boolean)
      .join('\n');
    const url = urlIdx >= 0 ? (cols[urlIdx] ?? '').trim() : '';
    const rawTags = tagsIdx >= 0 ? (cols[tagsIdx] ?? '').trim() : '';
    const tags = Array.from(
      new Set([
        ...rawTags
          .split(/[,;]/)
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        ...(listTag ? [listTag] : []),
      ])
    );

    const coords = extractCoordsFromGoogleUrl(url);
    const matched = coords ? matchRegionForCoords(coords.lat, coords.lng, regions) : null;

    candidates.push({
      tempId: `csv-${i}-${title.slice(0, 12)}`,
      name: title,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      status: defaultStatus,
      category: guessCategory(title, note),
      notes: note,
      tags,
      regionId: matched?.id ?? null,
      state: matched?.state ?? null,
      matchedRegionName: matched?.name ?? null,
      needsGeocoding: !coords,
      needsNameLookup: false,
      sourceUrl: url || undefined,
    });
  }

  return {
    ok: true,
    format: 'takeout-csv',
    candidates,
    totalRawCount: dataRows.length,
  };
}

function parseTakeoutGeoJson(
  obj: Record<string, unknown>,
  regions: RegionConfig[]
): GoogleImportParseResult | GoogleImportParseError {
  const features = obj.features as Array<Record<string, unknown>>;
  const candidates: ImportCandidate[] = [];

  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    const geom = f.geometry as { type?: string; coordinates?: [number, number] } | undefined;
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const loc = (props.location ?? {}) as Record<string, unknown>;

    if (!geom || geom.type !== 'Point' || !Array.isArray(geom.coordinates)) continue;
    const [lng, lat] = geom.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;

    const name = String(
      loc.name || props.Title || props.name || loc.address || 'Saved Google Place'
    ).trim();
    const address = typeof loc.address === 'string' ? loc.address : undefined;
    const notes = typeof props.Comment === 'string' ? props.Comment : '';
    const visitDate = toIsoDate(props.date ?? props['Updated']);
    const matched = matchRegionForCoords(lat, lng, regions);

    candidates.push({
      tempId: `geojson-${i}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
      name,
      lat,
      lng,
      address,
      status: 'visited',
      category: guessCategory(name, notes),
      visitDate,
      notes,
      tags: ['google-maps'],
      regionId: matched?.id ?? null,
      state: matched?.state ?? null,
      matchedRegionName: matched?.name ?? null,
      needsGeocoding: false,
      needsNameLookup: false,
    });
  }

  return {
    ok: true,
    format: 'takeout-geojson',
    candidates,
    totalRawCount: features.length,
  };
}

function parseModernTimeline(
  segments: Array<Record<string, unknown>>,
  regions: RegionConfig[]
): GoogleImportParseResult {
  const dedupeMap = new Map<string, ImportCandidate>();
  let rawVisits = 0;

  for (const seg of segments) {
    const visit = seg.visit as Record<string, unknown> | undefined;
    if (!visit) continue;
    rawVisits++;

    const top = (visit.topCandidate ?? {}) as Record<string, unknown>;
    const placeLoc = top.placeLocation as Record<string, unknown> | string | undefined;

    let coords: { lat: number; lng: number } | null = null;
    if (typeof placeLoc === 'string') {
      coords = parseLatLngString(placeLoc);
    } else if (placeLoc && typeof placeLoc === 'object') {
      if (typeof placeLoc.latLng === 'string') {
        coords = parseLatLngString(placeLoc.latLng);
      } else if (typeof placeLoc.latE7 === 'number' && typeof placeLoc.lngE7 === 'number') {
        coords = { lat: placeLoc.latE7 / 1e7, lng: placeLoc.lngE7 / 1e7 };
      } else if (typeof placeLoc.latitude === 'number' && typeof placeLoc.longitude === 'number') {
        coords = { lat: placeLoc.latitude, lng: placeLoc.longitude };
      }
    }
    if (!coords) continue;

    const semanticType = String(top.semanticType ?? '').toUpperCase();
    const isHomeOrWork = semanticType.includes('HOME') || semanticType.includes('WORK');
    const visitDate = toIsoDate(seg.startTime ?? seg.endTime);
    const placeId = typeof top.placeId === 'string' ? top.placeId : '';
    const explicitName =
      typeof top.name === 'string' && top.name.trim() ? top.name.trim() : undefined;
    const dedupeKey = placeId || `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;

    const existing = dedupeMap.get(dedupeKey);
    if (existing) {
      existing.visitCount = (existing.visitCount ?? 1) + 1;
      if (visitDate && (!existing.visitDate || visitDate > existing.visitDate)) {
        existing.visitDate = visitDate;
      }
      existing.notes = `Imported from Google Timeline · ${existing.visitCount} visits`;
      continue;
    }

    const matched = matchRegionForCoords(coords.lat, coords.lng, regions);
    const name =
      explicitName ?? `Visited Spot (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`;

    dedupeMap.set(dedupeKey, {
      tempId: `tl-${dedupeKey}`,
      name,
      lat: coords.lat,
      lng: coords.lng,
      status: 'visited',
      category: explicitName ? guessCategory(explicitName, '') : 'other',
      visitDate,
      notes: 'Imported from Google Timeline',
      tags: ['google-timeline'],
      regionId: matched?.id ?? null,
      state: matched?.state ?? null,
      matchedRegionName: matched?.name ?? null,
      isHomeOrWork,
      visitCount: 1,
      needsGeocoding: false,
      needsNameLookup: !explicitName,
    });
  }

  return {
    ok: true,
    format: 'timeline-modern',
    candidates: Array.from(dedupeMap.values()).sort((a, b) =>
      (b.visitDate ?? '').localeCompare(a.visitDate ?? '')
    ),
    totalRawCount: rawVisits,
  };
}

function parseLegacyTimeline(
  timelineObjects: Array<Record<string, unknown>>,
  regions: RegionConfig[]
): GoogleImportParseResult {
  const dedupeMap = new Map<string, ImportCandidate>();
  let rawVisits = 0;

  for (const item of timelineObjects) {
    const pv = item.placeVisit as Record<string, unknown> | undefined;
    if (!pv) continue;
    rawVisits++;

    const loc = (pv.location ?? {}) as Record<string, unknown>;
    const latE7 = loc.latitudeE7;
    const lngE7 = loc.longitudeE7;
    if (typeof latE7 !== 'number' || typeof lngE7 !== 'number') continue;

    const lat = latE7 / 1e7;
    const lng = lngE7 / 1e7;
    const semanticType = String(loc.semanticType ?? '').toUpperCase();
    const isHomeOrWork = semanticType.includes('HOME') || semanticType.includes('WORK');
    const duration = (pv.duration ?? {}) as Record<string, unknown>;
    const visitDate = toIsoDate(duration.startTimestamp ?? duration.endTimestamp);
    const placeId = typeof loc.placeId === 'string' ? loc.placeId : '';
    const dedupeKey = placeId || `${lat.toFixed(3)},${lng.toFixed(3)}`;

    const existing = dedupeMap.get(dedupeKey);
    if (existing) {
      existing.visitCount = (existing.visitCount ?? 1) + 1;
      if (visitDate && (!existing.visitDate || visitDate > existing.visitDate)) {
        existing.visitDate = visitDate;
      }
      existing.notes = `Imported from Google Timeline · ${existing.visitCount} visits`;
      continue;
    }

    const matched = matchRegionForCoords(lat, lng, regions);
    const rawName = typeof loc.name === 'string' && loc.name.trim() ? loc.name.trim() : undefined;
    const address = typeof loc.address === 'string' ? loc.address : undefined;
    const name = rawName ?? address?.split(',')[0] ?? `Visited Spot (${lat.toFixed(3)}, ${lng.toFixed(3)})`;

    dedupeMap.set(dedupeKey, {
      tempId: `legacy-${dedupeKey}`,
      name,
      lat,
      lng,
      address,
      status: 'visited',
      category: guessCategory(name, ''),
      visitDate,
      notes: 'Imported from Google Timeline',
      tags: ['google-timeline'],
      regionId: matched?.id ?? null,
      state: matched?.state ?? null,
      matchedRegionName: matched?.name ?? null,
      isHomeOrWork,
      visitCount: 1,
      needsGeocoding: false,
      needsNameLookup: !rawName,
    });
  }

  return {
    ok: true,
    format: 'timeline-legacy',
    candidates: Array.from(dedupeMap.values()).sort((a, b) =>
      (b.visitDate ?? '').localeCompare(a.visitDate ?? '')
    ),
    totalRawCount: rawVisits,
  };
}

/**
 * Auto-detects and parses Google Maps Timeline JSON, Takeout Saved Places GeoJSON,
 * or Takeout Saved List CSV into normalized ImportCandidates.
 */
export function parseGoogleExportFile(
  rawText: string,
  filename: string,
  regions: RegionConfig[]
): GoogleImportParseResult | GoogleImportParseError {
  if (filename.toLowerCase().endsWith('.csv') || (!rawText.trim().startsWith('{') && !rawText.trim().startsWith('['))) {
    return parseTakeoutCsv(rawText, filename, regions);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Could not parse JSON. Make sure you selected a valid Google Timeline or Takeout file.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Unrecognized JSON structure. Expected Google Timeline JSON or Takeout Saved Places GeoJSON.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  if (Array.isArray(obj.semanticSegments)) {
    return parseModernTimeline(obj.semanticSegments as Array<Record<string, unknown>>, regions);
  }

  if (Array.isArray(obj.timelineObjects)) {
    return parseLegacyTimeline(obj.timelineObjects as Array<Record<string, unknown>>, regions);
  }

  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    return parseTakeoutGeoJson(obj, regions);
  }

  return {
    ok: false,
    error:
      'Unrecognized Google export format. Supported: Timeline.json / location-history.json, Saved Places.json (GeoJSON), or Saved list CSVs.',
  };
}

export function candidateToPlace(
  candidate: ImportCandidate,
  fallbackRegion: RegionConfig,
  statusOverride?: PlaceStatus
): Place | null {
  if (candidate.lat === null || candidate.lng === null) return null;
  const now = new Date().toISOString();
  const status = statusOverride ?? candidate.status;
  return {
    id: `gmap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: candidate.name,
    state: candidate.state ?? fallbackRegion.state,
    regionId: candidate.regionId ?? fallbackRegion.id,
    lat: candidate.lat,
    lng: candidate.lng,
    address: candidate.address,
    status,
    category: candidate.category,
    visitDate: status === 'visited' ? candidate.visitDate : undefined,
    tags: candidate.tags,
    notes: candidate.notes,
    photos: [],
    isSample: false,
    createdAt: now,
    updatedAt: now,
  };
}
