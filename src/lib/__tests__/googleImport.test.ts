import { describe, expect, it } from 'vitest';
import {
  candidateToPlace,
  extractCoordsFromGoogleUrl,
  parseCsvRows,
  parseGoogleExportFile,
  parseLatLngString,
} from '../googleImport';
import type { RegionConfig } from '../../types/atlas';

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

describe('googleImport', () => {
  it('parses degree-formatted and geo: latLng strings', () => {
    expect(parseLatLngString('29.7372°, -95.3986°')).toEqual({ lat: 29.7372, lng: -95.3986 });
    expect(parseLatLngString('geo:32.7838,-96.7838')).toEqual({ lat: 32.7838, lng: -96.7838 });
    expect(parseLatLngString('invalid')).toBeNull();
  });

  it('extracts coordinates from Google Maps URLs when present', () => {
    expect(
      extractCoordsFromGoogleUrl('https://www.google.com/maps/place/Test/@29.7372,-95.3986,17z')
    ).toEqual({ lat: 29.7372, lng: -95.3986 });
    expect(extractCoordsFromGoogleUrl('https://www.google.com/maps/search/?api=1&query=Menil')).toBeNull();
  });

  it('parses modern on-device Timeline.json semanticSegments with deduplication and home tagging', () => {
    const timelineJson = JSON.stringify({
      semanticSegments: [
        {
          startTime: '2025-10-10T14:00:00Z',
          visit: {
            topCandidate: {
              placeId: 'ChIJ-menil',
              semanticType: 'TYPE_UNKNOWN',
              name: 'The Menil Collection',
              placeLocation: { latLng: '29.7372°, -95.3986°' },
            },
          },
        },
        {
          startTime: '2025-11-12T15:00:00Z',
          visit: {
            topCandidate: {
              placeId: 'ChIJ-menil',
              semanticType: 'TYPE_UNKNOWN',
              name: 'The Menil Collection',
              placeLocation: { latLng: '29.7372°, -95.3986°' },
            },
          },
        },
        {
          startTime: '2025-11-12T22:00:00Z',
          visit: {
            topCandidate: {
              placeId: 'ChIJ-home',
              semanticType: 'INFERRED_HOME',
              placeLocation: { latLng: '32.7800°, -96.8000°' },
            },
          },
        },
      ],
    });

    const result = parseGoogleExportFile(timelineJson, 'Timeline.json', regions);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.format).toBe('timeline-modern');
      expect(result.candidates).toHaveLength(2);
      const menil = result.candidates.find((c) => c.name === 'The Menil Collection');
      expect(menil?.regionId).toBe('tx-houston');
      expect(menil?.visitCount).toBe(2);
      expect(menil?.visitDate).toBe('2025-11-12');
      const home = result.candidates.find((c) => c.isHomeOrWork);
      expect(home?.regionId).toBe('tx-dallas');
    }
  });

  it('parses Takeout Saved Places.json GeoJSON features', () => {
    const geojson = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-96.7169, 32.8213] },
          properties: {
            date: '2025-10-26T18:00:00Z',
            location: { name: 'Dallas Arboretum', address: '8525 Garland Rd, Dallas, TX' },
          },
        },
      ],
    });

    const result = parseGoogleExportFile(geojson, 'Saved Places.json', regions);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.format).toBe('takeout-geojson');
      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].regionId).toBe('tx-dallas');
      expect(result.candidates[0].category).toBe('park');
      const place = candidateToPlace(result.candidates[0], regions[0]);
      expect(place?.name).toBe('Dallas Arboretum');
    }
  });

  it('parses Takeout Want to go.csv with quoted commas and sets wishlist status', () => {
    const csv = [
      'Title,Note,URL,Tags,Comment',
      '"Pecan Lodge, Deep Ellum","Try the brisket, arrive early",https://www.google.com/maps/place/Pecan+Lodge,bbq,',
      '"Hermann Park",Nice walk,"https://www.google.com/maps/@29.7176,-95.3905",parks,',
    ].join('\n');

    expect(parseCsvRows(csv)).toHaveLength(3);
    const result = parseGoogleExportFile(csv, 'Want to go.csv', regions);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.format).toBe('takeout-csv');
      expect(result.candidates).toHaveLength(2);
      expect(result.candidates[0].status).toBe('wishlist');
      expect(result.candidates[0].needsGeocoding).toBe(true);
      expect(result.candidates[1].needsGeocoding).toBe(false);
      expect(result.candidates[1].regionId).toBe('tx-houston');
    }
  });
});
