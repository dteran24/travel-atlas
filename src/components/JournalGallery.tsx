import { Calendar, Compass, Edit3, MapPin, Plus, Star } from 'lucide-react';
import { CATEGORY_MAP, type Place, type RegionConfig } from '../types/atlas';

interface JournalGalleryProps {
  places: Place[];
  regionsById: Map<string, RegionConfig>;
  activeRegion: RegionConfig;
  onLocateOnMap: (place: Place) => void;
  onEditPlace: (place: Place) => void;
  onOpenAddPlace: () => void;
}

export function JournalGallery({
  places,
  regionsById,
  activeRegion,
  onLocateOnMap,
  onEditPlace,
  onOpenAddPlace,
}: JournalGalleryProps) {
  return (
    <section className="journal-shell">
      <div className="journal-header">
        <div>
          <span className="journal-kicker">FIELD JOURNAL · {activeRegion.state.toUpperCase()}</span>
          <h2 className="journal-title">{activeRegion.name}</h2>
          <p className="journal-subtitle">
            {places.length} {places.length === 1 ? 'entry' : 'entries'} matching your current filters
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={onOpenAddPlace}>
          <Plus size={15} />
          <span>Log a New Spot</span>
        </button>
      </div>

      {places.length === 0 ? (
        <div className="journal-empty">
          <Compass size={32} strokeWidth={1.4} />
          <h3>Your journal is waiting for its next entry</h3>
          <p>Adjust your filters or add a new spot in {activeRegion.name}.</p>
        </div>
      ) : (
        <div className="journal-grid">
          {places.map((place) => {
            const cat = CATEGORY_MAP[place.category];
            const regionLabel = regionsById.get(place.regionId)?.name ?? place.state;
            const coverPhoto = place.photos[0];

            return (
              <article key={place.id} className="journal-card">
                {coverPhoto ? (
                  <div className="journal-card-media">
                    <img src={coverPhoto.url} alt={coverPhoto.caption || place.name} />
                    {place.photos.length > 1 && (
                      <span className="journal-photo-count">+{place.photos.length - 1}</span>
                    )}
                  </div>
                ) : (
                  <div
                    className="journal-card-monogram"
                    style={{ backgroundColor: cat.bgTint, borderBottomColor: `${cat.color}22` }}
                  >
                    <span className="monogram-kicker" style={{ color: cat.color }}>
                      {cat.label}
                    </span>
                    <span className="monogram-region">{regionLabel}</span>
                  </div>
                )}

                <div className="journal-card-body">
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

                  <h3 className="journal-card-title">{place.name}</h3>

                  <div className="journal-card-meta">
                    {place.visitDate && (
                      <span className="meta-item">
                        <Calendar size={12} /> {place.visitDate}
                      </span>
                    )}
                    {typeof place.rating === 'number' && place.rating > 0 && (
                      <span className="meta-item meta-stars">
                        <Star size={12} fill="currentColor" /> {place.rating}.0
                      </span>
                    )}
                    <span className="meta-item">
                      <MapPin size={12} /> {regionLabel}
                    </span>
                  </div>

                  {place.notes && <p className="journal-card-notes">{place.notes}</p>}

                  {place.tags.length > 0 && (
                    <div className="place-card-tags">
                      {place.tags.map((t) => (
                        <span key={t} className="tag-pill">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="journal-card-actions">
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => onLocateOnMap(place)}
                    >
                      <MapPin size={13} /> Locate on Map
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => onEditPlace(place)}
                    >
                      <Edit3 size={13} /> Edit
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
