import { describe, expect, it } from 'vitest';
import {
  buildInvertedMaskFeature,
  buildOutlineFeature,
  expandBoundsForPanning,
  validateBounds,
} from '../maskGeoJson';
import type { RegionConfig } from '../../types/atlas';

const houston: RegionConfig = {
  id: 'tx-houston',
  state: 'Texas',
  name: 'Houston',
  isStateOverview: false,
  center: [-95.3698, 29.7604],
  zoom: 10.2,
  bounds: [
    [-96.05, 29.35],
    [-94.82, 30.22],
  ],
};

describe('maskGeoJson', () => {
  it('validates normal bounds and rejects inverted or out-of-range bounds', () => {
    expect(validateBounds([[-96.05, 29.35], [-94.82, 30.22]])).toBe(true);
    expect(validateBounds([[-94.82, 29.35], [-96.05, 30.22]])).toBe(false);
    expect(validateBounds([[-96.05, 30.22], [-94.82, 29.35]])).toBe(false);
    expect(validateBounds([[-200, 29.35], [-94.82, 30.22]])).toBe(false);
    expect(validateBounds([[Number.NaN, 29.35], [-94.82, 30.22]])).toBe(false);
  });

  it('builds an inverted mask polygon with a closed hole from bounds when polygon is omitted', () => {
    const mask = buildInvertedMaskFeature(houston);
    expect(mask.geometry.type).toBe('Polygon');
    expect(mask.geometry.coordinates).toHaveLength(2);
    const hole = mask.geometry.coordinates[1];
    expect(hole[0]).toEqual(hole[hole.length - 1]);
    expect(hole).toHaveLength(5);
  });

  it('closes unclosed custom polygons in outline features', () => {
    const withUnclosed: RegionConfig = {
      ...houston,
      polygon: [
        [-95.9, 29.9],
        [-95.0, 29.9],
        [-95.0, 29.4],
        [-95.9, 29.4],
      ],
    };
    const outline = buildOutlineFeature(withUnclosed);
    expect(outline.geometry.coordinates[0]).toEqual(
      outline.geometry.coordinates[outline.geometry.coordinates.length - 1]
    );
  });

  it('expands bounds for smooth panning without exceeding world limits', () => {
    const expanded = expandBoundsForPanning(houston.bounds, 0.35);
    expect(expanded[0][0]).toBeLessThan(houston.bounds[0][0]);
    expect(expanded[1][0]).toBeGreaterThan(houston.bounds[1][0]);
    expect(expanded[0][1]).toBeLessThan(houston.bounds[0][1]);
    expect(expanded[1][1]).toBeGreaterThan(houston.bounds[1][1]);
  });
});
