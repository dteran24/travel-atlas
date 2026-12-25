import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSearchUrl, searchPlaces } from '../geocoding';

describe('geocoding', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('encodes region bounds into Nominatim viewbox and bounded=1', () => {
    const url = buildSearchUrl('Hermann Park', [
      [-96.05, 29.35],
      [-94.82, 30.22],
    ]);
    expect(url).toContain('viewbox=-96.05%2C30.22%2C-94.82%2C29.35');
    expect(url).toContain('bounded=1');
  });

  it('returns an empty array gracefully when Nominatim fails or rate-limits', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));
    const results = await searchPlaces('Hermann Park');
    expect(results).toEqual([]);
  });
});
