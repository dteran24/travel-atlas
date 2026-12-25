import { useEffect, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type { BoundsTuple, RegionConfig } from '../types/atlas';
import { searchPlaces, type GeocodingResult } from '../lib/geocoding';
import { validateBounds } from '../lib/maskGeoJson';

interface AddRegionModalProps {
  existingRegions: RegionConfig[];
  onSaveRegion: (region: RegionConfig) => void;
  onClose: () => void;
}

export function AddRegionModal({ existingRegions, onSaveRegion, onClose }: AddRegionModalProps) {
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<GeocodingResult[]>([]);
  const [lookingUp, setLookingUp] = useState(false);

  const [stateName, setStateName] = useState('');
  const [regionName, setRegionName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [isStateOverview, setIsStateOverview] = useState(false);
  const [swLat, setSwLat] = useState('');
  const [swLng, setSwLng] = useState('');
  const [neLat, setNeLat] = useState('');
  const [neLng, setNeLng] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleLookup = async () => {
    if (lookupQuery.trim().length < 2) return;
    setLookingUp(true);
    setError(null);
    const results = await searchPlaces(lookupQuery);
    setLookupResults(results);
    setLookingUp(false);
  };

  const applyLookupResult = (res: GeocodingResult) => {
    const parts = res.displayName.split(',').map((s) => s.trim());
    setRegionName(res.shortName);
    if (parts.length >= 2) {
      // Heuristic: pick the state segment if present
      const stateCandidate = parts.find((p) => /^[A-Z][a-z]+(\s[A-Z][a-z]+)?$/.test(p) && p !== res.shortName);
      if (stateCandidate && !stateName) {
        setStateName(stateCandidate);
      }
    }
    if (res.boundingBox) {
      const [[w, s], [e, n]] = res.boundingBox;
      setSwLng(w.toFixed(4));
      setSwLat(s.toFixed(4));
      setNeLng(e.toFixed(4));
      setNeLat(n.toFixed(4));
    } else {
      // Fallback 0.4-degree metro box around center
      setSwLng((res.lng - 0.4).toFixed(4));
      setSwLat((res.lat - 0.3).toFixed(4));
      setNeLng((res.lng + 0.4).toFixed(4));
      setNeLat((res.lat + 0.3).toFixed(4));
    }
    setLookupResults([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!stateName.trim() || !regionName.trim()) {
      setError('Please enter both a State and Region name.');
      return;
    }

    const bounds: BoundsTuple = [
      [Number.parseFloat(swLng), Number.parseFloat(swLat)],
      [Number.parseFloat(neLng), Number.parseFloat(neLat)],
    ];

    if (!validateBounds(bounds)) {
      setError('Invalid bounding box. Southwest lat/lng must be less than Northeast lat/lng.');
      return;
    }

    const slug = `${stateName}-${regionName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const id = existingRegions.some((r) => r.id === slug)
      ? `${slug}-${Date.now().toString(36)}`
      : slug;

    const centerLng = (bounds[0][0] + bounds[1][0]) / 2;
    const centerLat = (bounds[0][1] + bounds[1][1]) / 2;

    onSaveRegion({
      id,
      state: stateName.trim(),
      name: regionName.trim(),
      subtitle: subtitle.trim() || undefined,
      isStateOverview,
      center: [centerLng, centerLat],
      zoom: isStateOverview ? 6.2 : 10.2,
      bounds,
      isCustom: true,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Add New State or Region"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="modal-kicker">EXPAND YOUR ATLAS</span>
            <h2 className="modal-title">Add State or Region</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          <div className="form-field">
            <label className="form-label">Auto-Fill Bounds via City or State Lookup</label>
            <div className="lookup-row">
              <div className="search-input-wrap">
                <Search size={14} className="search-icon" />
                <input
                  type="text"
                  className="search-input"
                  placeholder='e.g., "Austin, Texas" or "San Diego, California"'
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLookup();
                    }
                  }}
                />
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleLookup}
                disabled={lookingUp}
              >
                {lookingUp ? <Loader2 size={14} className="spin-icon" /> : 'Find'}
              </button>
            </div>

            {lookupResults.length > 0 && (
              <ul className="geocode-results">
                {lookupResults.map((res, idx) => (
                  <li key={`${res.lat}-${res.lng}-${idx}`}>
                    <button
                      type="button"
                      className="geocode-item"
                      onClick={() => applyLookupResult(res)}
                    >
                      <MapPin size={13} />
                      <span>
                        <strong>{res.shortName}</strong>
                        <small>{res.displayName}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="region-state">
                State *
              </label>
              <input
                id="region-state"
                type="text"
                className="text-input"
                placeholder="e.g., Texas or California"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="region-name">
                Region / Metro Name *
              </label>
              <input
                id="region-name"
                type="text"
                className="text-input"
                placeholder="e.g., Austin or Bay Area"
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="region-subtitle">
              Subtitle (optional)
            </label>
            <input
              id="region-subtitle"
              type="text"
              className="text-input"
              placeholder="e.g., Hill Country & Live Music"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isStateOverview}
              onChange={(e) => setIsStateOverview(e.target.checked)}
            />
            <span>This is a full-state overview (shows all places across this state)</span>
          </label>

          <div className="bounds-grid">
            <div className="form-field">
              <label className="form-label">SW Latitude</label>
              <input
                type="number"
                step="any"
                className="text-input"
                value={swLat}
                onChange={(e) => setSwLat(e.target.value)}
                placeholder="30.05"
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">SW Longitude</label>
              <input
                type="number"
                step="any"
                className="text-input"
                value={swLng}
                onChange={(e) => setSwLng(e.target.value)}
                placeholder="-98.10"
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">NE Latitude</label>
              <input
                type="number"
                step="any"
                className="text-input"
                value={neLat}
                onChange={(e) => setNeLat(e.target.value)}
                placeholder="30.55"
                required
              />
            </div>
            <div className="form-field">
              <label className="form-label">NE Longitude</label>
              <input
                type="number"
                step="any"
                className="text-input"
                value={neLng}
                onChange={(e) => setNeLng(e.target.value)}
                placeholder="-97.45"
                required
              />
            </div>
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Add to Atlas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
