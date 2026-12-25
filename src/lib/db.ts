import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AtlasBackup, MapThemeId, Place, RegionConfig } from '../types/atlas';

interface TravelAtlasDB extends DBSchema {
  places: {
    key: string;
    value: Place;
    indexes: { 'by-region': string; 'by-state': string; 'by-status': string };
  };
  custom_regions: {
    key: string;
    value: RegionConfig;
  };
  meta: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'travel-atlas-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<TravelAtlasDB>> | null = null;

function getDb(): Promise<IDBPDatabase<TravelAtlasDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TravelAtlasDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('places')) {
          const store = db.createObjectStore('places', { keyPath: 'id' });
          store.createIndex('by-region', 'regionId');
          store.createIndex('by-state', 'state');
          store.createIndex('by-status', 'status');
        }
        if (!db.objectStoreNames.contains('custom_regions')) {
          db.createObjectStore('custom_regions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllPlaces(): Promise<Place[]> {
  const db = await getDb();
  const places = await db.getAll('places');
  return places.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function savePlace(place: Place): Promise<void> {
  const db = await getDb();
  await db.put('places', place);
}

export async function deletePlace(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('places', id);
}

export async function clearSamplePlaces(): Promise<number> {
  const db = await getDb();
  const all = await db.getAll('places');
  const samples = all.filter((p) => p.isSample);
  const tx = db.transaction('places', 'readwrite');
  for (const sample of samples) {
    await tx.store.delete(sample.id);
  }
  await tx.done;
  return samples.length;
}

export async function getCustomRegions(): Promise<RegionConfig[]> {
  const db = await getDb();
  return db.getAll('custom_regions');
}

export async function saveCustomRegion(region: RegionConfig): Promise<void> {
  const db = await getDb();
  await db.put('custom_regions', { ...region, isCustom: true });
}

export async function deleteCustomRegion(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('custom_regions', id);
}

export async function getSavedMapTheme(): Promise<MapThemeId> {
  const db = await getDb();
  const val = await db.get('meta', 'mapTheme');
  if (val === 'parchment' || val === 'classic' || val === 'minimal') {
    return val;
  }
  return 'parchment';
}

export async function setSavedMapTheme(theme: MapThemeId): Promise<void> {
  const db = await getDb();
  await db.put('meta', theme, 'mapTheme');
}

export async function seedIfNeeded(seedPlaces: Place[]): Promise<boolean> {
  const db = await getDb();
  const seeded = await db.get('meta', 'seeded');
  if (seeded) return false;

  const existing = await db.count('places');
  if (existing === 0 && seedPlaces.length > 0) {
    const tx = db.transaction('places', 'readwrite');
    for (const place of seedPlaces) {
      await tx.store.put(place);
    }
    await tx.done;
  }
  await db.put('meta', true, 'seeded');
  return true;
}

export async function replaceAllFromBackup(
  places: Place[],
  customRegions: RegionConfig[],
  mode: 'merge' | 'replace'
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['places', 'custom_regions', 'meta'], 'readwrite');
  if (mode === 'replace') {
    await tx.objectStore('places').clear();
    await tx.objectStore('custom_regions').clear();
  }
  for (const place of places) {
    await tx.objectStore('places').put(place);
  }
  for (const region of customRegions) {
    await tx.objectStore('custom_regions').put({ ...region, isCustom: true });
  }
  await tx.objectStore('meta').put(true, 'seeded');
  await tx.done;
}

export async function buildBackupSnapshot(): Promise<AtlasBackup> {
  const [places, customRegions] = await Promise.all([getAllPlaces(), getCustomRegions()]);
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    places,
    customRegions,
  };
}
