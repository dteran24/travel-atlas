import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Compass, Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import {
  CATEGORY_MAP,
  type MapThemeId,
  type Place,
  type RegionConfig,
} from '../types/atlas';
import { applyEditorialTheme, MAP_THEME_LIST, MAP_THEMES } from '../lib/mapStyles';
import {
  buildInvertedMaskFeature,
  buildOutlineFeature,
  expandBoundsForPanning,
} from '../lib/maskGeoJson';

interface AtlasMapProps {
  region: RegionConfig;
  places: Place[];
  selectedPlaceId: string | null;
  hoveredPlaceId: string | null;
  mapTheme: MapThemeId;
  dropPinMode: boolean;
  onChangeMapTheme: (theme: MapThemeId) => void;
  onSelectPlace: (placeId: string) => void;
  onMapClickToAdd: (lat: number, lng: number) => void;
}

const MASK_SOURCE_ID = 'atlas-focus-mask-source';
const MASK_LAYER_ID = 'atlas-focus-mask-fill';
const OUTLINE_SOURCE_ID = 'atlas-focus-outline-source';
const OUTLINE_LAYER_ID = 'atlas-focus-outline-line';

export function AtlasMap({
  region,
  places,
  selectedPlaceId,
  hoveredPlaceId,
  mapTheme,
  dropPinMode,
  onChangeMapTheme,
  onSelectPlace,
  onMapClickToAdd,
}: AtlasMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>>(
    new Map()
  );
  const regionRef = useRef(region);
  const themeRef = useRef(mapTheme);
  const onMapClickRef = useRef(onMapClickToAdd);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const loadedThemeUrlRef = useRef<string>('');

  regionRef.current = region;
  themeRef.current = mapTheme;
  onMapClickRef.current = onMapClickToAdd;
  onSelectPlaceRef.current = onSelectPlace;

  function syncMaskAndOutline(map: maplibregl.Map, targetRegion: RegionConfig, themeId: MapThemeId) {
    if (!map.isStyleLoaded()) return;
    const theme = MAP_THEMES[themeId];
    const maskFeature = buildInvertedMaskFeature(targetRegion);
    const outlineFeature = buildOutlineFeature(targetRegion);

    const existingMask = map.getSource(MASK_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existingMask) {
      existingMask.setData(maskFeature);
    } else {
      map.addSource(MASK_SOURCE_ID, { type: 'geojson', data: maskFeature });
      map.addLayer({
        id: MASK_LAYER_ID,
        type: 'fill',
        source: MASK_SOURCE_ID,
        paint: {
          'fill-color': theme.maskFillColor,
          'fill-opacity': theme.maskFillOpacity,
        },
      });
    }

    if (map.getLayer(MASK_LAYER_ID)) {
      map.setPaintProperty(MASK_LAYER_ID, 'fill-color', theme.maskFillColor);
      map.setPaintProperty(MASK_LAYER_ID, 'fill-opacity', theme.maskFillOpacity);
    }

    const existingOutline = map.getSource(OUTLINE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existingOutline) {
      existingOutline.setData(outlineFeature);
    } else {
      map.addSource(OUTLINE_SOURCE_ID, { type: 'geojson', data: outlineFeature });
      map.addLayer({
        id: OUTLINE_LAYER_ID,
        type: 'line',
        source: OUTLINE_SOURCE_ID,
        paint: {
          'line-color': theme.outlineColor,
          'line-width': 2,
          'line-dasharray': [4, 2.5],
          'line-opacity': 0.85,
        },
      });
    }

    if (map.getLayer(OUTLINE_LAYER_ID)) {
      map.setPaintProperty(OUTLINE_LAYER_ID, 'line-color', theme.outlineColor);
    }
  }

  // Initialize MapLibre instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialTheme = MAP_THEMES[themeRef.current];
    loadedThemeUrlRef.current = initialTheme.baseStyleUrl;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: initialTheme.baseStyleUrl,
      center: regionRef.current.center,
      zoom: regionRef.current.zoom,
      maxBounds: expandBoundsForPanning(regionRef.current.bounds),
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    map.on('style.load', () => {
      applyEditorialTheme(map, themeRef.current);
      syncMaskAndOutline(map, regionRef.current, themeRef.current);
    });

    map.on('click', (event) => {
      const target = event.originalEvent.target as HTMLElement | null;
      if (target?.closest('.atlas-pin')) return;
      onMapClickRef.current(event.lngLat.lat, event.lngLat.lng);
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch MapLibre base style & editorial theme
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const theme = MAP_THEMES[mapTheme];
    if (loadedThemeUrlRef.current !== theme.baseStyleUrl) {
      loadedThemeUrlRef.current = theme.baseStyleUrl;
      map.setStyle(theme.baseStyleUrl);
    } else if (map.isStyleLoaded()) {
      // Reload clean base style when switching between parchment <-> minimal (both share positron URL)
      map.setStyle(theme.baseStyleUrl);
    }
  }, [mapTheme]);

  // Update active region focus mask, maxBounds, and flyToBounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Temporarily clear maxBounds before flying so smooth transitions across regions work cleanly
    map.setMaxBounds(null);
    map.fitBounds(region.bounds, {
      padding: { top: 64, bottom: 52, left: 48, right: 48 },
      duration: 900,
      maxZoom: region.isStateOverview ? 6.6 : 11.2,
    });

    const lockTimer = setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.setMaxBounds(expandBoundsForPanning(region.bounds));
      }
    }, 950);

    if (map.isStyleLoaded()) {
      syncMaskAndOutline(map, region, themeRef.current);
    }

    return () => clearTimeout(lockTimer);
  }, [region]);

  // Sync HTML editorial markers with filtered places
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const nextIds = new Set(places.map((p) => p.id));

    // Remove markers no longer in filtered list
    for (const [id, entry] of markersRef.current.entries()) {
      if (!nextIds.has(id)) {
        entry.marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Add or update markers
    for (const place of places) {
      const cat = CATEGORY_MAP[place.category];
      const existing = markersRef.current.get(place.id);

      if (existing) {
        existing.marker.setLngLat([place.lng, place.lat]);
        existing.el.dataset.status = place.status;
        existing.el.style.setProperty('--pin-color', cat.color);
        existing.el.setAttribute('aria-label', `${place.name} (${place.status})`);
        const label = existing.el.querySelector('.atlas-pin-tooltip');
        if (label) label.textContent = place.name;
      } else {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'atlas-pin';
        el.dataset.status = place.status;
        el.dataset.placeId = place.id;
        el.style.setProperty('--pin-color', cat.color);
        el.setAttribute('aria-label', `${place.name} (${place.status})`);
        el.innerHTML = `
          <span class="atlas-pin-dot"></span>
          <span class="atlas-pin-tooltip"></span>
        `;
        const tooltip = el.querySelector('.atlas-pin-tooltip');
        if (tooltip) tooltip.textContent = place.name;

        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectPlaceRef.current(place.id);
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([place.lng, place.lat])
          .addTo(map);

        markersRef.current.set(place.id, { marker, el });
      }
    }
  }, [places]);

  // Highlight selected / hovered marker and gently pan to selected pin
  useEffect(() => {
    for (const [id, { el }] of markersRef.current.entries()) {
      el.classList.toggle('is-selected', id === selectedPlaceId);
      el.classList.toggle('is-hovered', id === hoveredPlaceId);
    }

    if (selectedPlaceId && mapRef.current) {
      const target = places.find((p) => p.id === selectedPlaceId);
      if (target) {
        mapRef.current.easeTo({
          center: [target.lng, target.lat],
          zoom: Math.max(mapRef.current.getZoom(), region.isStateOverview ? 7.8 : 11.8),
          duration: 550,
        });
      }
    }
  }, [selectedPlaceId, hoveredPlaceId, places, region.isStateOverview]);

  const handleRecenter = () => {
    mapRef.current?.fitBounds(region.bounds, {
      padding: { top: 64, bottom: 52, left: 48, right: 48 },
      duration: 650,
      maxZoom: region.isStateOverview ? 6.6 : 11.2,
    });
  };

  return (
    <div className={`atlas-map-wrapper ${dropPinMode ? 'is-drop-mode' : ''}`}>
      <div ref={containerRef} className="atlas-map-canvas" />

      {/* Top-left floating style selector */}
      <div className="map-floating-bar map-style-bar" role="group" aria-label="Map style">
        <Layers size={14} className="map-bar-icon" />
        {MAP_THEME_LIST.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`map-style-chip ${mapTheme === t.id ? 'is-active' : ''}`}
            onClick={() => onChangeMapTheme(t.id)}
            title={t.description}
          >
            {t.label.replace('Editorial ', '').replace('Atlas ', '').replace('Clean ', '')}
          </button>
        ))}
      </div>

      {/* Subtle click-to-add editorial hint */}
      <div className="map-hint-pill">
        <span className="map-hint-dot" />
        {dropPinMode
          ? 'Click anywhere on the map to drop your new pin'
          : `Focused on ${region.name} · Click map to log a spot`}
      </div>

      {/* Bottom-right editorial zoom & recenter controls */}
      <div className="map-controls-stack">
        <button
          type="button"
          className="map-ctrl-btn"
          onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          className="map-ctrl-btn"
          onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          className="map-ctrl-btn"
          onClick={handleRecenter}
          title={`Recenter on ${region.name}`}
          aria-label={`Recenter on ${region.name}`}
        >
          <LocateFixed size={16} />
        </button>
        <button
          type="button"
          className="map-ctrl-btn"
          onClick={() => mapRef.current?.resetNorthPitch({ duration: 350 })}
          title="Reset north"
          aria-label="Reset north"
        >
          <Compass size={16} />
        </button>
      </div>

      {/* Compact map legend */}
      <div className="map-legend-pill">
        <span className="legend-item">
          <span className="legend-dot is-visited" /> Visited
        </span>
        <span className="legend-item">
          <span className="legend-dot is-wishlist" /> Want to Go
        </span>
      </div>
    </div>
  );
}
