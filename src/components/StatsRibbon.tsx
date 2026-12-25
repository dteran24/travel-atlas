import { Bookmark, CheckCircle2, Sparkles, Star, Trash2 } from 'lucide-react';
import type { Place, RegionConfig } from '../types/atlas';

interface StatsRibbonProps {
  region: RegionConfig;
  regionPlaces: Place[];
  hasSamplePlaces: boolean;
  onClearSamples: () => void;
}

export function StatsRibbon({
  region,
  regionPlaces,
  hasSamplePlaces,
  onClearSamples,
}: StatsRibbonProps) {
  const visitedCount = regionPlaces.filter((p) => p.status === 'visited').length;
  const wishlistCount = regionPlaces.filter((p) => p.status === 'wishlist').length;
  const rated = regionPlaces.filter((p) => typeof p.rating === 'number' && p.rating > 0);
  const avgRating =
    rated.length > 0
      ? (rated.reduce((sum, p) => sum + (p.rating ?? 0), 0) / rated.length).toFixed(1)
      : null;

  return (
    <div className="stats-ribbon">
      <div className="stats-summary">
        <div className="stats-region-heading">
          <span className="stats-region-name">{region.name}</span>
          {region.subtitle && <span className="stats-region-sub">{region.subtitle}</span>}
        </div>
        <div className="stats-metrics">
          <span className="stat-chip stat-visited">
            <CheckCircle2 size={13} />
            <strong>{visitedCount}</strong> Visited
          </span>
          <span className="stat-chip stat-wishlist">
            <Bookmark size={13} />
            <strong>{wishlistCount}</strong> Want to Go
          </span>
          {avgRating && (
            <span className="stat-chip stat-rating">
              <Star size={13} />
              <strong>{avgRating}</strong> avg
            </span>
          )}
        </div>
      </div>

      {hasSamplePlaces && (
        <div className="sample-banner">
          <div className="sample-banner-text">
            <Sparkles size={13} />
            <span>Showing starter Houston &amp; Dallas sample spots.</span>
          </div>
          <button type="button" className="sample-clear-btn" onClick={onClearSamples}>
            <Trash2 size={12} />
            <span>Clear samples</span>
          </button>
        </div>
      )}
    </div>
  );
}
