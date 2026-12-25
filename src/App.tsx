import { useEffect, useMemo, useState } from 'react';
import { Compass } from 'lucide-react';
import type {
  MapThemeId,
  Place,
  PlaceFilters,
  RegionConfig,
  ViewMode,
} from './types/atlas';
import {
  clearSamplePlaces,
  deletePlace,
  getAllPlaces,
  getCustomRegions,
  getSavedMapTheme,
  replaceAllFromBackup,
  saveCustomRegion,
  savePlace,
  seedIfNeeded,
  setSavedMapTheme,
} from './lib/db';
import {
  applyPlaceFilters,
  collectAllTags,
  filterPlacesForRegion,
  resolveRegionForPoint,
} from './lib/filters';
import { Header } from './components/Header';
import { StatsRibbon } from './components/StatsRibbon';
import { FilterBar } from './components/FilterBar';
import { PlaceSidebar } from './components/PlaceSidebar';
import { AtlasMap } from './components/AtlasMap';
import { PlaceDetailDrawer } from './components/PlaceDetailDrawer';
import { PlaceFormModal } from './components/PlaceFormModal';
import { JournalGallery } from './components/JournalGallery';
import { AddRegionModal } from './components/AddRegionModal';
import { BackupModal } from './components/BackupModal';

const DEFAULT_FILTERS: PlaceFilters = {
  query: '',
  status: 'all',
  category: 'all',
  minRating: 0,
  tag: '',
};

export function App() {
  const [loading, setLoading] = useState(true);
  const [baseRegions, setBaseRegions] = useState<RegionConfig[]>([]);
  const [customRegions, setCustomRegions] = useState<RegionConfig[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [activeRegionId, setActiveRegionId] = useState<string>('tx-all');
  const [mapTheme, setMapTheme] = useState<MapThemeId>('parchment');
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [filters, setFilters] = useState<PlaceFilters>(DEFAULT_FILTERS);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [hoveredPlaceId, setHoveredPlaceId] = useState<string | null>(null);

  // Modals
  const [placeModalState, setPlaceModalState] = useState<{
    open: boolean;
    editingPlace?: Place | null;
    coords?: { lat: number; lng: number } | null;
  }>({ open: false });
  const [addRegionOpen, setAddRegionOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

  // Initial load: fetch static regions.json & places.json, hydrate IndexedDB
  useEffect(() => {
    let cancelled = false;
    async function init() {
      const base = import.meta.env.BASE_URL;
      const [regionsRes, seedPlacesRes] = await Promise.all([
        fetch(`${base}regions.json`),
        fetch(`${base}places.json`),
      ]);
      const loadedRegions: RegionConfig[] = regionsRes.ok ? await regionsRes.json() : [];
      const seedPlaces: Place[] = seedPlacesRes.ok ? await seedPlacesRes.json() : [];

      await seedIfNeeded(seedPlaces);
      const [storedPlaces, storedCustomRegions, savedTheme] = await Promise.all([
        getAllPlaces(),
        getCustomRegions(),
        getSavedMapTheme(),
      ]);

      if (cancelled) return;
      setBaseRegions(loadedRegions);
      setCustomRegions(storedCustomRegions);
      setPlaces(storedPlaces);
      setMapTheme(savedTheme);
      if (loadedRegions.length > 0) {
        setActiveRegionId(loadedRegions[0].id);
      }
      setLoading(false);
    }

    init().catch(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const allRegions = useMemo(
    () => [...baseRegions, ...customRegions],
    [baseRegions, customRegions]
  );

  const regionsById = useMemo(
    () => new Map(allRegions.map((r) => [r.id, r])),
    [allRegions]
  );

  const activeRegion = useMemo(
    () => regionsById.get(activeRegionId) ?? allRegions[0],
    [regionsById, activeRegionId, allRegions]
  );

  const states = useMemo(
    () => Array.from(new Set(allRegions.map((r) => r.state))),
    [allRegions]
  );

  const regionsInActiveState = useMemo(() => {
    if (!activeRegion) return [];
    return allRegions.filter((r) => r.state === activeRegion.state);
  }, [allRegions, activeRegion]);

  const regionPlaces = useMemo(() => {
    if (!activeRegion) return [];
    return filterPlacesForRegion(places, activeRegion);
  }, [places, activeRegion]);

  const availableTags = useMemo(() => collectAllTags(regionPlaces), [regionPlaces]);

  const filteredPlaces = useMemo(
    () => applyPlaceFilters(regionPlaces, filters),
    [regionPlaces, filters]
  );

  const selectedPlace = useMemo(
    () => filteredPlaces.find((p) => p.id === selectedPlaceId) ?? null,
    [filteredPlaces, selectedPlaceId]
  );

  const hasSamplePlaces = useMemo(() => places.some((p) => p.isSample), [places]);

  const handleSelectState = (state: string) => {
    const firstInState = allRegions.find((r) => r.state === state);
    if (firstInState) {
      setActiveRegionId(firstInState.id);
      setSelectedPlaceId(null);
    }
  };

  const handleSelectRegion = (regionId: string) => {
    setActiveRegionId(regionId);
    setSelectedPlaceId(null);
  };

  const handleChangeMapTheme = async (theme: MapThemeId) => {
    setMapTheme(theme);
    await setSavedMapTheme(theme);
  };

  const handleMapClickToAdd = (lat: number, lng: number) => {
    setSelectedPlaceId(null);
    setPlaceModalState({ open: true, editingPlace: null, coords: { lat, lng } });
  };

  const handleSavePlace = async (
    draft: Omit<Place, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (!activeRegion) return;
    const now = new Date().toISOString();
    const existing = existingId ? places.find((p) => p.id === existingId) : undefined;

    // If created while viewing All Texas (state overview), smartly assign to Houston/Dallas if inside bounds
    const targetRegion = existing
      ? regionsById.get(existing.regionId) ?? activeRegion
      : resolveRegionForPoint(draft.lat, draft.lng, allRegions, activeRegion);

    const record: Place = {
      ...draft,
      id: existing?.id ?? `place-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      regionId: targetRegion.id,
      state: targetRegion.state,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await savePlace(record);
    const updated = await getAllPlaces();
    setPlaces(updated);
    setSelectedPlaceId(record.id);
    setPlaceModalState({ open: false });
  };

  const handleDeletePlace = async (place: Place) => {
    await deletePlace(place.id);
    setPlaces((prev) => prev.filter((p) => p.id !== place.id));
    if (selectedPlaceId === place.id) {
      setSelectedPlaceId(null);
    }
  };

  const handleToggleStatus = async (place: Place) => {
    const nextStatus = place.status === 'visited' ? 'wishlist' : 'visited';
    const updatedPlace: Place = {
      ...place,
      status: nextStatus,
      visitDate:
        nextStatus === 'visited'
          ? place.visitDate || new Date().toISOString().slice(0, 10)
          : undefined,
      updatedAt: new Date().toISOString(),
    };
    await savePlace(updatedPlace);
    setPlaces((prev) => prev.map((p) => (p.id === place.id ? updatedPlace : p)));
  };

  const handleClearSamples = async () => {
    await clearSamplePlaces();
    const updated = await getAllPlaces();
    setPlaces(updated);
    setSelectedPlaceId(null);
  };

  const handleSaveCustomRegion = async (region: RegionConfig) => {
    await saveCustomRegion(region);
    const updated = await getCustomRegions();
    setCustomRegions(updated);
    setActiveRegionId(region.id);
    setSelectedPlaceId(null);
    setAddRegionOpen(false);
  };

  const handleImportBackup = async (
    importedPlaces: Place[],
    importedRegions: RegionConfig[],
    mode: 'merge' | 'replace'
  ) => {
    await replaceAllFromBackup(importedPlaces, importedRegions, mode);
    const [nextPlaces, nextRegions] = await Promise.all([
      getAllPlaces(),
      getCustomRegions(),
    ]);
    setPlaces(nextPlaces);
    setCustomRegions(nextRegions);
    setSelectedPlaceId(null);
  };

  const handleLocateFromJournal = (place: Place) => {
    if (regionsById.has(place.regionId)) {
      setActiveRegionId(place.regionId);
    }
    setViewMode('map');
    setSelectedPlaceId(place.id);
  };

  if (loading || !activeRegion) {
    return (
      <div className="loading-screen">
        <Compass size={28} strokeWidth={1.6} />
        <span>Unfolding Travel Atlas…</span>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Header
        states={states}
        activeState={activeRegion.state}
        regionsInState={regionsInActiveState}
        activeRegionId={activeRegion.id}
        viewMode={viewMode}
        onSelectState={handleSelectState}
        onSelectRegion={handleSelectRegion}
        onChangeViewMode={setViewMode}
        onOpenAddPlace={() =>
          setPlaceModalState({ open: true, editingPlace: null, coords: null })
        }
        onOpenAddRegion={() => setAddRegionOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
      />

      {viewMode === 'map' ? (
        <main className="workspace-split">
          <section className="sidebar-column" aria-label="Places sidebar">
            <StatsRibbon
              region={activeRegion}
              regionPlaces={regionPlaces}
              hasSamplePlaces={hasSamplePlaces}
              onClearSamples={handleClearSamples}
            />
            <FilterBar
              filters={filters}
              availableTags={availableTags}
              onChange={setFilters}
            />
            <PlaceSidebar
              places={filteredPlaces}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={setSelectedPlaceId}
              onHoverPlace={setHoveredPlaceId}
              onOpenAddPlace={() =>
                setPlaceModalState({ open: true, editingPlace: null, coords: null })
              }
            />
          </section>

          <section className="map-stage" aria-label="Interactive regional map">
            <AtlasMap
              region={activeRegion}
              places={filteredPlaces}
              selectedPlaceId={selectedPlaceId}
              hoveredPlaceId={hoveredPlaceId}
              mapTheme={mapTheme}
              dropPinMode={false}
              onChangeMapTheme={handleChangeMapTheme}
              onSelectPlace={setSelectedPlaceId}
              onMapClickToAdd={handleMapClickToAdd}
            />

            {selectedPlace && (
              <PlaceDetailDrawer
                place={selectedPlace}
                regionName={regionsById.get(selectedPlace.regionId)?.name ?? activeRegion.name}
                onClose={() => setSelectedPlaceId(null)}
                onEdit={(place) =>
                  setPlaceModalState({ open: true, editingPlace: place, coords: null })
                }
                onDelete={handleDeletePlace}
                onToggleStatus={handleToggleStatus}
              />
            )}
          </section>
        </main>
      ) : (
        <JournalGallery
          places={filteredPlaces}
          regionsById={regionsById}
          activeRegion={activeRegion}
          onLocateOnMap={handleLocateFromJournal}
          onEditPlace={(place) =>
            setPlaceModalState({ open: true, editingPlace: place, coords: null })
          }
          onOpenAddPlace={() =>
            setPlaceModalState({ open: true, editingPlace: null, coords: null })
          }
        />
      )}

      {placeModalState.open && (
        <PlaceFormModal
          activeRegion={activeRegion}
          initialPlace={placeModalState.editingPlace}
          initialCoords={placeModalState.coords}
          onSave={handleSavePlace}
          onClose={() => setPlaceModalState({ open: false })}
        />
      )}

      {addRegionOpen && (
        <AddRegionModal
          existingRegions={allRegions}
          onSaveRegion={handleSaveCustomRegion}
          onClose={() => setAddRegionOpen(false)}
        />
      )}

      {backupOpen && (
        <BackupModal
          totalPlaces={places.length}
          customRegionCount={customRegions.length}
          regions={allRegions}
          activeRegion={activeRegion}
          existingPlaces={places}
          onImport={handleImportBackup}
          onClose={() => setBackupOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
