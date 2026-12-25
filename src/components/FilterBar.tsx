import { Search, SlidersHorizontal, X } from 'lucide-react';
import { CATEGORIES, type PlaceFilters } from '../types/atlas';

interface FilterBarProps {
  filters: PlaceFilters;
  availableTags: string[];
  onChange: (next: PlaceFilters) => void;
}

export function FilterBar({ filters, availableTags, onChange }: FilterBarProps) {
  const hasActiveFilters =
    filters.query.trim() !== '' ||
    filters.status !== 'all' ||
    filters.category !== 'all' ||
    filters.minRating > 0 ||
    filters.tag !== '';

  const resetFilters = () =>
    onChange({ query: '', status: 'all', category: 'all', minRating: 0, tag: '' });

  return (
    <div className="filter-bar">
      <div className="filter-search-row">
        <div className="search-input-wrap">
          <Search size={14} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search places, notes, tags…"
            value={filters.query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
          />
          {filters.query && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onChange({ ...filters, query: '' })}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {hasActiveFilters && (
          <button type="button" className="filter-reset-btn" onClick={resetFilters}>
            Reset
          </button>
        )}
      </div>

      <div className="filter-status-row">
        {(['all', 'visited', 'wishlist'] as const).map((status) => (
          <button
            key={status}
            type="button"
            className={`status-pill ${filters.status === status ? 'is-active' : ''}`}
            onClick={() => onChange({ ...filters, status })}
          >
            {status === 'all' ? 'All' : status === 'visited' ? 'Visited' : 'Want to Go'}
          </button>
        ))}

        <div className="filter-selects">
          <select
            className="mini-select"
            aria-label="Minimum rating"
            value={filters.minRating}
            onChange={(e) => onChange({ ...filters, minRating: Number(e.target.value) })}
          >
            <option value={0}>Any ★</option>
            <option value={3}>3+ ★</option>
            <option value={4}>4+ ★</option>
            <option value={5}>5 ★</option>
          </select>

          {availableTags.length > 0 && (
            <select
              className="mini-select"
              aria-label="Filter by tag"
              value={filters.tag}
              onChange={(e) => onChange({ ...filters, tag: e.target.value })}
            >
              <option value="">All tags</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="category-chips-row" role="group" aria-label="Filter by category">
        <button
          type="button"
          className={`cat-chip ${filters.category === 'all' ? 'is-active' : ''}`}
          onClick={() => onChange({ ...filters, category: 'all' })}
        >
          <SlidersHorizontal size={11} />
          <span>All</span>
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`cat-chip ${filters.category === cat.id ? 'is-active' : ''}`}
            onClick={() =>
              onChange({
                ...filters,
                category: filters.category === cat.id ? 'all' : cat.id,
              })
            }
          >
            <span className="cat-dot" style={{ backgroundColor: cat.color }} />
            <span>{cat.shortLabel}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
