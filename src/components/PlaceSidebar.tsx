import { Calendar, Camera, MapPin, Plus, Star } from 'lucide-react';
import { CATEGORY_MAP, type Place } from '../types/atlas';

interface PlaceSidebarProps {
  places: Place[];
  selectedPlaceId: string | null;
  onSelectPlace: (id: string) => void;
  onHoverPlace: (id: string | null) => void;
  onOpenAddPlace: () => void;
}

export function PlaceSidebar({
  places,
  selectedPlaceId,
  onSelectPlace,
  onHoverPlace,
  onOpenAddPlace,
}: PlaceSidebarProps) {
  if (places.length === 0) {
    return (
      <div className="place-list-empty">
        <MapPin size={26} strokeWidth={1.5} />
        <h3>No spots match yet</h3>
        <p>Click anywhere on the map or log a new spot to start building your journal.</p>
        <button type="button" className="btn-primary" onClick={onOpenAddPlace}>
          <Plus size={14} />
          <span>Log a Spot</span>
        </button>
      </div>
    );
  }

  return (
    <div className="place-list" role="list">
      {places.map((place) => {
        const cat = CATEGORY_MAP[place.category];
        const isSelected = place.id === selectedPlaceId;
        return (
          <button
            key={place.id}
            type="button"
            role="listitem"
            className={`place-card ${isSelected ? 'is-selected' : ''}`}
            onClick={() => onSelectPlace(place.id)}
            onMouseEnter={() => onHoverPlace(place.id)}
            onMouseLeave={() => onHoverPlace(null)}
          >
            <div className="place-card-top">
              <span
                className="place-cat-pill"
                style={{ color: cat.color, backgroundColor: cat.bgTint }}
              >
                <span className="cat-dot" style={{ backgroundColor: cat.color }} />
                {cat.shortLabel}
              </span>
              <span className={`place-status-badge status-${place.status}`}>
                {place.status === 'visited' ? 'Visited' : 'Want to Go'}
              </span>
            </div>

            <h3 className="place-card-title">{place.name}</h3>

            {place.notes && <p className="place-card-notes">{place.notes}</p>}

            <div className="place-card-meta">
              {place.visitDate && (
                <span className="meta-item">
                  <Calendar size={11} />
                  {place.visitDate}
                </span>
              )}
              {typeof place.rating === 'number' && place.rating > 0 && (
                <span className="meta-item meta-stars">
                  <Star size={11} fill="currentColor" />
                  {place.rating}/5
                </span>
              )}
              {place.photos.length > 0 && (
                <span className="meta-item">
                  <Camera size={11} />
                  {place.photos.length}
                </span>
              )}
            </div>

            {place.tags.length > 0 && (
              <div className="place-card-tags">
                {place.tags.slice(0, 4).map((t) => (
                  <span key={t} className="tag-pill">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
