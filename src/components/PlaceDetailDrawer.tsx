import {
  Bookmark,
  Calendar,
  CheckCircle2,
  Edit3,
  MapPin,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_MAP, type Place } from '../types/atlas';

interface PlaceDetailDrawerProps {
  place: Place;
  regionName: string;
  onClose: () => void;
  onEdit: (place: Place) => void;
  onDelete: (place: Place) => void;
  onToggleStatus: (place: Place) => void;
}

export function PlaceDetailDrawer({
  place,
  regionName,
  onClose,
  onEdit,
  onDelete,
  onToggleStatus,
}: PlaceDetailDrawerProps) {
  const cat = CATEGORY_MAP[place.category];

  return (
    <aside className="detail-drawer" aria-label={`Details for ${place.name}`}>
      <div className="detail-drawer-header">
        <span
          className="place-cat-pill"
          style={{ color: cat.color, backgroundColor: cat.bgTint }}
        >
          <span className="cat-dot" style={{ backgroundColor: cat.color }} />
          {cat.label}
        </span>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close place details"
        >
          <X size={16} />
        </button>
      </div>

      <div className="detail-drawer-body">
        <h2 className="detail-title">{place.name}</h2>

        <div className="detail-subline">
          <span className={`place-status-badge status-${place.status}`}>
            {place.status === 'visited' ? 'Visited' : 'Want to Go'}
          </span>
          <span className="detail-region-tag">
            {regionName}, {place.state}
          </span>
        </div>

        {place.photos.length > 0 && (
          <div className="detail-photos">
            {place.photos.map((photo) => (
              <figure key={photo.id} className="detail-photo-frame">
                <img src={photo.url} alt={photo.caption || place.name} />
                {photo.caption && <figcaption>{photo.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}

        <div className="detail-meta-grid">
          {place.visitDate && (
            <div className="detail-meta-box">
              <span className="detail-meta-label">
                <Calendar size={12} /> Visit Date
              </span>
              <span className="detail-meta-value">{place.visitDate}</span>
            </div>
          )}
          {typeof place.rating === 'number' && place.rating > 0 && (
            <div className="detail-meta-box">
              <span className="detail-meta-label">
                <Star size={12} /> Rating
              </span>
              <span className="detail-meta-value detail-stars">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    size={13}
                    fill={i < (place.rating ?? 0) ? 'currentColor' : 'none'}
                  />
                ))}
              </span>
            </div>
          )}
        </div>

        {place.address && (
          <div className="detail-address">
            <MapPin size={13} />
            <span>{place.address}</span>
          </div>
        )}

        <div className="detail-notes-block">
          <h4>Field Notes</h4>
          <p>{place.notes || 'No notes written yet.'}</p>
        </div>

        {place.tags.length > 0 && (
          <div className="detail-tags">
            {place.tags.map((t) => (
              <span key={t} className="tag-pill">
                #{t}
              </span>
            ))}
          </div>
        )}

        <div className="detail-coords">
          Coordinates: {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
        </div>
      </div>

      <div className="detail-drawer-footer">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onToggleStatus(place)}
        >
          {place.status === 'visited' ? (
            <>
              <Bookmark size={14} /> Move to Wishlist
            </>
          ) : (
            <>
              <CheckCircle2 size={14} /> Mark Visited
            </>
          )}
        </button>

        <div className="detail-footer-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onEdit(place)}
            title="Edit place"
          >
            <Edit3 size={14} /> Edit
          </button>
          <button
            type="button"
            className="btn-danger-ghost"
            onClick={() => onDelete(place)}
            title="Delete place"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}
