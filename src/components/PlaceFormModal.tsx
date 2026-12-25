import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Link2,
  Loader2,
  MapPin,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  type Place,
  type PlaceCategory,
  type PlacePhoto,
  type PlaceStatus,
  type RegionConfig,
} from '../types/atlas';
import { reverseGeocode, searchPlaces, type GeocodingResult } from '../lib/geocoding';
import { compressImageFile, isValidImageUrl } from '../lib/photos';

interface PlaceFormModalProps {
  activeRegion: RegionConfig;
  initialPlace?: Place | null;
  initialCoords?: { lat: number; lng: number } | null;
  onSave: (place: Omit<Place, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void;
  onClose: () => void;
}

export function PlaceFormModal({
  activeRegion,
  initialPlace,
  initialCoords,
  onSave,
  onClose,
}: PlaceFormModalProps) {
  const isEditing = Boolean(initialPlace);
  const [name, setName] = useState(initialPlace?.name ?? '');
  const [status, setStatus] = useState<PlaceStatus>(initialPlace?.status ?? 'visited');
  const [category, setCategory] = useState<PlaceCategory>(initialPlace?.category ?? 'food');
  const [visitDate, setVisitDate] = useState(
    initialPlace?.visitDate ?? (initialPlace ? '' : new Date().toISOString().slice(0, 10))
  );
  const [rating, setRating] = useState<number>(initialPlace?.rating ?? 0);
  const [tagsText, setTagsText] = useState(initialPlace?.tags.join(', ') ?? '');
  const [notes, setNotes] = useState(initialPlace?.notes ?? '');
  const [address, setAddress] = useState(initialPlace?.address ?? '');
  const [lat, setLat] = useState<number>(
    initialPlace?.lat ?? initialCoords?.lat ?? activeRegion.center[1]
  );
  const [lng, setLng] = useState<number>(
    initialPlace?.lng ?? initialCoords?.lng ?? activeRegion.center[0]
  );
  const [photos, setPhotos] = useState<PlacePhoto[]>(initialPlace?.photos ?? []);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Nominatim search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Reverse geocode if opened from a fresh map click
  useEffect(() => {
    if (!initialPlace && initialCoords) {
      let cancelled = false;
      reverseGeocode(initialCoords.lat, initialCoords.lng).then((resolved) => {
        if (!cancelled && resolved) {
          setAddress((prev) => prev || resolved);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [initialPlace, initialCoords]);

  // Debounced Nominatim search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      setSearchNotice(null);
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      setSearchNotice(null);

      const results = await searchPlaces(trimmed, activeRegion.bounds, controller.signal);
      if (!controller.signal.aborted) {
        setSearchResults(results);
        setSearching(false);
        if (results.length === 0) {
          setSearchNotice('No matches in this region — you can still enter details manually.');
        }
      }
    }, 380);

    return () => clearTimeout(timer);
  }, [searchQuery, activeRegion.bounds]);

  // Escape key to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePickResult = (res: GeocodingResult) => {
    setLat(res.lat);
    setLng(res.lng);
    setAddress(res.displayName);
    if (!name.trim()) {
      setName(res.shortName);
    }
    setSearchQuery('');
    setSearchResults([]);
    setSearchNotice(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setPhotoError(null);

    try {
      const added: PlacePhoto[] = [];
      for (const file of Array.from(files)) {
        const compressed = await compressImageFile(file);
        added.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: compressed,
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddPhotoUrl = () => {
    setPhotoError(null);
    if (!isValidImageUrl(photoUrlInput)) {
      setPhotoError('Please enter a valid http:// or https:// image URL.');
      return;
    }
    setPhotos((prev) => [
      ...prev,
      {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url: photoUrlInput.trim(),
      },
    ]);
    setPhotoUrlInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Please enter a name for this place.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setFormError('Please provide valid coordinates.');
      return;
    }

    const parsedTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
          .filter(Boolean)
      )
    );

    onSave(
      {
        name: name.trim(),
        state: initialPlace?.state ?? activeRegion.state,
        regionId: initialPlace?.regionId ?? activeRegion.id,
        lat,
        lng,
        address: address.trim() || undefined,
        status,
        category,
        visitDate: status === 'visited' && visitDate ? visitDate : undefined,
        rating: rating > 0 ? rating : undefined,
        tags: parsedTags,
        notes: notes.trim(),
        photos,
        isSample: false,
      },
      initialPlace?.id
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-lg"
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit Place' : 'Log a New Place'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="modal-kicker">{activeRegion.name}, {activeRegion.state}</span>
            <h2 className="modal-title">{isEditing ? 'Edit Spot' : 'Log a New Spot'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          {/* Free OpenStreetMap Nominatim place search */}
          <div className="form-field">
            <label className="form-label">Search Place or Address (OpenStreetMap)</label>
            <div className="search-input-wrap">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder={`Search in ${activeRegion.name} (e.g. "Buffalo Bayou Park")…`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searching && <Loader2 size={14} className="spin-icon" />}
            </div>

            {searchResults.length > 0 && (
              <ul className="geocode-results">
                {searchResults.map((res, idx) => (
                  <li key={`${res.lat}-${res.lng}-${idx}`}>
                    <button
                      type="button"
                      className="geocode-item"
                      onClick={() => handlePickResult(res)}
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
            {searchNotice && <p className="field-hint">{searchNotice}</p>}
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="place-name">
                Place Name *
              </label>
              <input
                id="place-name"
                type="text"
                className="text-input"
                placeholder="e.g., The Menil Collection"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                }}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">Status</label>
              <div className="segmented-control">
                <button
                  type="button"
                  className={status === 'visited' ? 'is-active' : ''}
                  onClick={() => setStatus('visited')}
                >
                  Visited
                </button>
                <button
                  type="button"
                  className={status === 'wishlist' ? 'is-active' : ''}
                  onClick={() => setStatus('wishlist')}
                >
                  Want to Go
                </button>
              </div>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Category</label>
            <div className="category-grid">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-select-btn ${category === cat.id ? 'is-active' : ''}`}
                  style={
                    category === cat.id
                      ? { borderColor: cat.color, backgroundColor: cat.bgTint, color: cat.color }
                      : undefined
                  }
                  onClick={() => setCategory(cat.id)}
                >
                  <span className="cat-dot" style={{ backgroundColor: cat.color }} />
                  <span>{cat.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="place-date">
                Visit Date
              </label>
              <input
                id="place-date"
                type="date"
                className="text-input"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                disabled={status === 'wishlist'}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Rating</label>
              <div className="star-picker">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`star-btn ${n <= rating ? 'is-filled' : ''}`}
                    onClick={() => setRating(rating === n ? 0 : n)}
                    aria-label={`${n} stars`}
                  >
                    <Star size={18} fill={n <= rating ? 'currentColor' : 'none'} />
                  </button>
                ))}
                {rating > 0 && <span className="star-label">{rating} / 5</span>}
              </div>
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="place-notes">
              Field Notes
            </label>
            <textarea
              id="place-notes"
              className="textarea-input"
              rows={3}
              placeholder="What stood out? Favorite dish, best time of day, tips for next time…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="place-tags">
                Tags (comma-separated)
              </label>
              <input
                id="place-tags"
                type="text"
                className="text-input"
                placeholder="coffee, sunset, walkable"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="place-address">
                Address / Neighborhood
              </label>
              <input
                id="place-address"
                type="text"
                className="text-input"
                placeholder="Optional street address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          {/* Coordinates readout */}
          <div className="coords-row">
            <MapPin size={13} />
            <span>
              Pin Location: <strong>{lat.toFixed(5)}</strong>, <strong>{lng.toFixed(5)}</strong>
            </span>
          </div>

          {/* Photos section */}
          <div className="form-field">
            <label className="form-label">
              <Camera size={13} /> Photos (auto-compressed for local storage)
            </label>
            <div className="photo-controls">
              <label className="btn-secondary btn-sm file-upload-btn">
                <Upload size={13} />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={handleFileUpload}
                />
              </label>

              <div className="photo-url-row">
                <input
                  type="url"
                  className="text-input text-input-sm"
                  placeholder="Or paste an image URL…"
                  value={photoUrlInput}
                  onChange={(e) => setPhotoUrlInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={handleAddPhotoUrl}
                >
                  <Link2 size={13} /> Add
                </button>
              </div>
            </div>

            {photoError && <p className="form-error">{photoError}</p>}

            {photos.length > 0 && (
              <div className="photo-thumb-grid">
                {photos.map((photo) => (
                  <div key={photo.id} className="photo-thumb">
                    <img src={photo.url} alt="Uploaded preview" />
                    <button
                      type="button"
                      className="photo-remove-btn"
                      onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                      aria-label="Remove photo"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {formError && <p className="form-error">{formError}</p>}

          <div className="modal-footer">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {isEditing ? 'Save Changes' : 'Save to Atlas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
