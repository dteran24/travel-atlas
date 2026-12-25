import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Loader2,
  MapPin,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Place, PlaceStatus, RegionConfig } from '../types/atlas';
import {
  candidateToPlace,
  matchRegionForCoords,
  parseGoogleExportFile,
  type GoogleSourceFormat,
  type ImportCandidate,
} from '../lib/googleImport';
import { reverseGeocode, searchPlaces } from '../lib/geocoding';

interface GoogleImportTabProps {
  regions: RegionConfig[];
  activeRegion: RegionConfig;
  existingPlaces: Place[];
  onImportPlaces: (places: Place[]) => Promise<void>;
}

const FORMAT_LABELS: Record<GoogleSourceFormat, string> = {
  'timeline-modern': 'Google Maps Timeline (On-Device JSON)',
  'timeline-legacy': 'Google Timeline (Takeout Semantic JSON)',
  'takeout-geojson': 'Google Takeout Starred Places (GeoJSON)',
  'takeout-csv': 'Google Takeout Saved List (CSV)',
};

export function GoogleImportTab({
  regions,
  activeRegion,
  existingPlaces,
  onImportPlaces,
}: GoogleImportTabProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [format, setFormat] = useState<GoogleSourceFormat | null>(null);
  const [candidates, setCandidates] = useState<ImportCandidate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [onlyInRegions, setOnlyInRegions] = useState(true);
  const [skipHomeWork, setSkipHomeWork] = useState(true);
  const [statusOverride, setStatusOverride] = useState<PlaceStatus>('visited');

  const [enriching, setEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const stopEnrichRef = useRef(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const visibleCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (skipHomeWork && c.isHomeOrWork) return false;
      if (onlyInRegions && !c.needsGeocoding && !c.regionId) return false;
      return true;
    });
  }, [candidates, skipHomeWork, onlyInRegions]);

  const needsGeocodeCount = useMemo(
    () => visibleCandidates.filter((c) => c.needsGeocoding).length,
    [visibleCandidates]
  );

  const needsNameCount = useMemo(
    () => visibleCandidates.filter((c) => c.needsNameLookup && !c.needsGeocoding).length,
    [visibleCandidates]
  );

  const readySelectedCandidates = useMemo(
    () =>
      visibleCandidates.filter(
        (c) => selectedIds.has(c.tempId) && c.lat !== null && c.lng !== null
      ),
    [visibleCandidates, selectedIds]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const text = await file.text();
      const parsed = parseGoogleExportFile(text, file.name, regions);
      if (!parsed.ok) {
        setErrorMessage(parsed.error);
        setCandidates([]);
        setFormat(null);
        return;
      }

      setFormat(parsed.format);
      setCandidates(parsed.candidates);

      const defaultStatus = parsed.candidates[0]?.status ?? 'visited';
      setStatusOverride(defaultStatus);

      // Auto-select ready spots inside the user's Atlas regions (skipping Home/Work)
      const initialSelected = new Set(
        parsed.candidates
          .filter((c) => !c.isHomeOrWork && (c.regionId !== null || c.needsGeocoding))
          .map((c) => c.tempId)
      );
      setSelectedIds(initialSelected);
    } catch {
      setErrorMessage('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(visibleCandidates.map((c) => c.tempId)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleEnrichViaOsm = async () => {
    const targets = visibleCandidates.filter(
      (c) => selectedIds.has(c.tempId) && (c.needsGeocoding || c.needsNameLookup)
    );
    if (targets.length === 0) return;

    stopEnrichRef.current = false;
    setEnriching(true);
    setEnrichProgress({ done: 0, total: targets.length });
    setErrorMessage(null);

    const updatedMap = new Map<string, Partial<ImportCandidate>>();

    for (let i = 0; i < targets.length; i++) {
      if (stopEnrichRef.current) break;
      const item = targets[i];

      if (item.needsGeocoding) {
        const results = await searchPlaces(item.name, activeRegion.bounds);
        const match = results[0];
        if (match) {
          const region = matchRegionForCoords(match.lat, match.lng, regions);
          updatedMap.set(item.tempId, {
            lat: match.lat,
            lng: match.lng,
            address: match.displayName,
            regionId: region?.id ?? activeRegion.id,
            state: region?.state ?? activeRegion.state,
            matchedRegionName: region?.name ?? activeRegion.name,
            needsGeocoding: false,
          });
        }
      } else if (item.needsNameLookup && item.lat !== null && item.lng !== null) {
        const addr = await reverseGeocode(item.lat, item.lng);
        if (addr) {
          updatedMap.set(item.tempId, {
            name: addr.split(',')[0].trim() || item.name,
            address: addr,
            needsNameLookup: false,
          });
        }
      }

      setEnrichProgress({ done: i + 1, total: targets.length });
      if (updatedMap.size > 0) {
        setCandidates((prev) =>
          prev.map((c) => (updatedMap.has(c.tempId) ? { ...c, ...updatedMap.get(c.tempId) } : c))
        );
      }

      // Respect Nominatim 1 req/sec rate limit
      if (i < targets.length - 1 && !stopEnrichRef.current) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
      }
    }

    setEnriching(false);
    setEnrichProgress(null);
  };

  const handleCommitImport = async () => {
    setErrorMessage(null);
    const existingKeys = new Set(
      existingPlaces.map(
        (p) => `${p.name.toLowerCase().trim()}|${p.lat.toFixed(3)},${p.lng.toFixed(3)}`
      )
    );

    const toImport: Place[] = [];
    let skippedDupes = 0;

    for (const c of readySelectedCandidates) {
      const place = candidateToPlace(c, activeRegion, statusOverride);
      if (!place) continue;
      const key = `${place.name.toLowerCase().trim()}|${place.lat.toFixed(3)},${place.lng.toFixed(3)}`;
      if (existingKeys.has(key)) {
        skippedDupes++;
        continue;
      }
      existingKeys.add(key);
      toImport.push(place);
    }

    if (toImport.length === 0) {
      setErrorMessage(
        skippedDupes > 0
          ? 'All selected places are already in your Travel Atlas.'
          : 'Select at least one place with coordinates to import.'
      );
      return;
    }

    await onImportPlaces(toImport);
    setSuccessMessage(
      `Imported ${toImport.length} place${toImport.length === 1 ? '' : 's'} into Travel Atlas${
        skippedDupes > 0 ? ` (${skippedDupes} duplicate${skippedDupes === 1 ? '' : 's'} skipped)` : ''
      }.`
    );
  };

  return (
    <div className="google-import-tab">
      <div className="guide-accordion">
        <button
          type="button"
          className="guide-toggle-btn"
          onClick={() => setShowGuide((v) => !v)}
        >
          <span>
            <Compass size={14} /> How to export your Google Maps &amp; Timeline files
          </span>
          {showGuide ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        {showGuide && (
          <div className="guide-steps">
            <p>
              <strong>1. Timeline (Visited + Dates):</strong>
              <br />• <em>Android:</em> Phone Settings → Location → Location services → Timeline →{' '}
              <strong>Export Timeline data</strong> (<code>Timeline.json</code>)
              <br />• <em>iPhone:</em> Google Maps → Profile → Settings → Location &amp; Privacy →{' '}
              <strong>Export Timeline data</strong> (<code>location-history.json</code>)
            </p>
            <p>
              <strong>2. Starred Places (Instant GeoJSON):</strong> Go to{' '}
              <code>takeout.google.com</code> → select <strong>Maps (your places)</strong> → upload{' '}
              <code>Saved Places.json</code>.
            </p>
            <p>
              <strong>3. Want to Go / Favorites Lists (CSV):</strong> Go to{' '}
              <code>takeout.google.com</code> → select <strong>Saved</strong> → upload{' '}
              <code>Want to go.csv</code> or <code>Favorites.csv</code>.
            </p>
            <p className="field-hint">
              100% private — your file is parsed locally in your browser and never uploaded to any
              server.
            </p>
          </div>
        )}
      </div>

      <div className="google-upload-row">
        <label className="btn-primary file-upload-btn">
          <Upload size={14} />
          <span>Choose Google JSON / CSV File…</span>
          <input
            type="file"
            accept=".json,.geojson,.csv,application/json,text/csv"
            hidden
            onChange={handleFileChange}
          />
        </label>
        {format && <span className="format-pill">{FORMAT_LABELS[format]}</span>}
      </div>

      {candidates.length > 0 && (
        <>
          <div className="import-controls-bar">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={onlyInRegions}
                onChange={(e) => setOnlyInRegions(e.target.checked)}
              />
              <span>Only inside my Atlas regions</span>
            </label>

            {(format === 'timeline-modern' || format === 'timeline-legacy') && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={skipHomeWork}
                  onChange={(e) => setSkipHomeWork(e.target.checked)}
                />
                <span>Skip Home &amp; Work</span>
              </label>
            )}

            <div className="segmented-control" style={{ maxWidth: 220 }}>
              <button
                type="button"
                className={statusOverride === 'visited' ? 'is-active' : ''}
                onClick={() => setStatusOverride('visited')}
              >
                Visited
              </button>
              <button
                type="button"
                className={statusOverride === 'wishlist' ? 'is-active' : ''}
                onClick={() => setStatusOverride('wishlist')}
              >
                Want to Go
              </button>
            </div>
          </div>

          {(needsGeocodeCount > 0 || needsNameCount > 0) && (
            <div className="enrich-banner">
              <div>
                <Sparkles size={14} />
                <span>
                  {needsGeocodeCount > 0
                    ? `${needsGeocodeCount} CSV entries need coordinates from OpenStreetMap.`
                    : `${needsNameCount} Timeline stops only have coordinates — look up street/venue names?`}
                </span>
              </div>
              {enriching ? (
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => {
                    stopEnrichRef.current = true;
                  }}
                >
                  <Loader2 size={13} className="spin-inline" />
                  Stop ({enrichProgress?.done}/{enrichProgress?.total})
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={handleEnrichViaOsm}
                >
                  {needsGeocodeCount > 0 ? 'Find Coordinates' : 'Lookup Names'}
                </button>
              )}
            </div>
          )}

          <div className="preview-header-row">
            <span className="field-hint">
              Showing <strong>{visibleCandidates.length}</strong> spots ·{' '}
              <strong>{readySelectedCandidates.length}</strong> ready to import
            </span>
            <div className="preview-bulk-btns">
              <button type="button" className="filter-reset-btn" onClick={selectAllVisible}>
                Select all
              </button>
              <button type="button" className="filter-reset-btn" onClick={clearSelection}>
                Clear
              </button>
            </div>
          </div>

          <div className="import-preview-list">
            {visibleCandidates.length === 0 ? (
              <p className="field-hint" style={{ padding: 14, textAlign: 'center' }}>
                No spots matched your current Atlas regions. Uncheck &ldquo;Only inside my Atlas
                regions&rdquo; to see all {candidates.length} entries.
              </p>
            ) : (
              visibleCandidates.slice(0, 250).map((item) => (
                <label key={item.tempId} className="import-preview-row">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(item.tempId)}
                    onChange={() => toggleSelect(item.tempId)}
                  />
                  <div className="import-preview-main">
                    <span className="import-preview-name">{item.name}</span>
                    <span className="import-preview-sub">
                      {item.matchedRegionName ? (
                        <span className="preview-region-pill">{item.matchedRegionName}</span>
                      ) : item.needsGeocoding ? (
                        <span className="preview-warn-pill">Needs coordinates</span>
                      ) : (
                        <span className="preview-muted-pill">Outside regions</span>
                      )}
                      {item.visitDate && <span>· {item.visitDate}</span>}
                      {item.visitCount && item.visitCount > 1 && (
                        <span>· {item.visitCount} visits</span>
                      )}
                    </span>
                  </div>
                  <MapPin
                    size={13}
                    className={item.lat !== null ? 'pin-ready' : 'pin-missing'}
                  />
                </label>
              ))
            )}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn-primary"
              disabled={readySelectedCandidates.length === 0 || enriching}
              onClick={handleCommitImport}
            >
              Import {readySelectedCandidates.length} Selected Spot
              {readySelectedCandidates.length === 1 ? '' : 's'}
            </button>
          </div>
        </>
      )}

      {successMessage && (
        <div className="backup-feedback is-success">
          <CheckCircle2 size={15} />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && <p className="form-error">{errorMessage}</p>}
    </div>
  );
}
