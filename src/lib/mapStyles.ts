import type { Map as MapLibreMap } from 'maplibre-gl';
import type { MapThemeId } from '../types/atlas';

export interface MapThemeMeta {
  id: MapThemeId;
  label: string;
  description: string;
  baseStyleUrl: string;
  maskFillColor: string;
  maskFillOpacity: number;
  outlineColor: string;
}

export const MAP_THEMES: Record<MapThemeId, MapThemeMeta> = {
  parchment: {
    id: 'parchment',
    label: 'Editorial Parchment',
    description: 'Warm ivory paper, muted sage parks & ink labels',
    baseStyleUrl: 'https://tiles.openfreemap.org/styles/positron',
    maskFillColor: '#EFE7D8',
    maskFillOpacity: 0.68,
    outlineColor: '#8A7760',
  },
  classic: {
    id: 'classic',
    label: 'Atlas Classic',
    description: 'Rich cartographic detail with subtle editorial warmth',
    baseStyleUrl: 'https://tiles.openfreemap.org/styles/liberty',
    maskFillColor: '#EAE2D3',
    maskFillOpacity: 0.62,
    outlineColor: '#75634D',
  },
  minimal: {
    id: 'minimal',
    label: 'Clean Minimal',
    description: 'Crisp pale basemap so your pins pop maximally',
    baseStyleUrl: 'https://tiles.openfreemap.org/styles/positron',
    maskFillColor: '#E9E6E1',
    maskFillOpacity: 0.65,
    outlineColor: '#7A736B',
  },
};

export const MAP_THEME_LIST: MapThemeMeta[] = [
  MAP_THEMES.parchment,
  MAP_THEMES.classic,
  MAP_THEMES.minimal,
];

/**
 * Customizes OpenFreeMap vector paint properties live on style.load to produce
 * a bespoke Warm Editorial / Travel-Journal Atlas look.
 */
export function applyEditorialTheme(map: MapLibreMap, themeId: MapThemeId): void {
  if (themeId === 'minimal') return;

  const style = map.getStyle();
  if (!style?.layers) return;

  for (const layer of style.layers) {
    const id = layer.id.toLowerCase();
    try {
      if (layer.type === 'background') {
        map.setPaintProperty(
          layer.id,
          'background-color',
          themeId === 'parchment' ? '#F6F1E7' : '#F4EFE4'
        );
      } else if (layer.type === 'fill') {
        if (id.includes('water')) {
          map.setPaintProperty(
            layer.id,
            'fill-color',
            themeId === 'parchment' ? '#C9D9E2' : '#BDD2DF'
          );
        } else if (id.includes('park') || id.includes('wood') || id.includes('grass') || id.includes('green')) {
          map.setPaintProperty(
            layer.id,
            'fill-color',
            themeId === 'parchment' ? '#DDE6D5' : '#D5E2CC'
          );
        } else if (id.includes('building')) {
          map.setPaintProperty(
            layer.id,
            'fill-color',
            themeId === 'parchment' ? '#ECE4D6' : '#E8DFCF'
          );
        } else if (id.includes('land') || id.includes('residential') || id.includes('industrial')) {
          map.setPaintProperty(
            layer.id,
            'fill-color',
            themeId === 'parchment' ? '#F2EBDD' : '#EFE8D9'
          );
        }
      } else if (layer.type === 'line') {
        if (id.includes('water')) {
          map.setPaintProperty(layer.id, 'line-color', '#C4D6E0');
        } else if (id.includes('motorway') || id.includes('highway') || id.includes('trunk')) {
          map.setPaintProperty(
            layer.id,
            'line-color',
            themeId === 'parchment' ? '#DECAB0' : '#D9B98B'
          );
        } else if (id.includes('road') || id.includes('street') || id.includes('primary') || id.includes('secondary')) {
          map.setPaintProperty(
            layer.id,
            'line-color',
            themeId === 'parchment' ? '#E7DFD2' : '#E5DCCB'
          );
        } else if (id.includes('boundary')) {
          map.setPaintProperty(layer.id, 'line-color', '#B7A995');
        }
      } else if (layer.type === 'symbol') {
        if (id.includes('water')) {
          map.setPaintProperty(layer.id, 'text-color', '#5B7484');
        } else if (id.includes('place') || id.includes('city') || id.includes('town') || id.includes('label')) {
          map.setPaintProperty(layer.id, 'text-color', '#2B2621');
          map.setPaintProperty(layer.id, 'text-halo-color', '#FAF7F2');
        }
      }
    } catch {
      // Skip layers whose paint properties use incompatible expressions
    }
  }
}
