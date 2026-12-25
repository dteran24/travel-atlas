import { describe, expect, it } from 'vitest';
import { parseBackupJson } from '../backup';

const validPlace = {
  id: 'p-1',
  name: 'The Menil Collection',
  state: 'Texas',
  regionId: 'tx-houston',
  lat: 29.7372,
  lng: -95.3986,
  status: 'visited',
  category: 'museum',
  tags: ['art'],
  notes: 'Quiet sunlit galleries',
  photos: [],
  createdAt: '2025-11-14T18:30:00.000Z',
  updatedAt: '2025-11-14T18:30:00.000Z',
};

describe('parseBackupJson', () => {
  it('parses a full AtlasBackup JSON object', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2025-12-01T00:00:00.000Z',
      places: [validPlace],
      customRegions: [
        {
          id: 'tx-austin',
          state: 'Texas',
          name: 'Austin',
          isStateOverview: false,
          center: [-97.7431, 30.2672],
          zoom: 10.2,
          bounds: [
            [-98.1, 30.05],
            [-97.45, 30.55],
          ],
        },
      ],
    });
    const res = parseBackupJson(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.places).toHaveLength(1);
      expect(res.customRegions).toHaveLength(1);
    }
  });

  it('supports importing a plain Place[] array like public/places.json', () => {
    const res = parseBackupJson(JSON.stringify([validPlace]));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.places).toHaveLength(1);
      expect(res.customRegions).toEqual([]);
    }
  });

  it('rejects malformed JSON safely', () => {
    const res = parseBackupJson('{ not valid json');
    expect(res.ok).toBe(false);
  });

  it('rejects objects missing a places array', () => {
    const res = parseBackupJson(JSON.stringify({ hello: 'world' }));
    expect(res.ok).toBe(false);
  });

  it('rejects arrays with no valid Place entries', () => {
    const res = parseBackupJson(JSON.stringify([{ id: '', name: 123 }]));
    expect(res.ok).toBe(false);
  });
});
