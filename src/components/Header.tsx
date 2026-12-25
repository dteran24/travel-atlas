import { BookOpen, Compass, Download, Map as MapIcon, Plus, PlusCircle } from 'lucide-react';
import type { RegionConfig, ViewMode } from '../types/atlas';

interface HeaderProps {
  states: string[];
  activeState: string;
  regionsInState: RegionConfig[];
  activeRegionId: string;
  viewMode: ViewMode;
  onSelectState: (state: string) => void;
  onSelectRegion: (regionId: string) => void;
  onChangeViewMode: (mode: ViewMode) => void;
  onOpenAddPlace: () => void;
  onOpenAddRegion: () => void;
  onOpenBackup: () => void;
}

export function Header({
  states,
  activeState,
  regionsInState,
  activeRegionId,
  viewMode,
  onSelectState,
  onSelectRegion,
  onChangeViewMode,
  onOpenAddPlace,
  onOpenAddRegion,
  onOpenBackup,
}: HeaderProps) {
  return (
    <header className="atlas-header">
      <div className="header-left">
        <div className="brand-mark">
          <Compass size={20} strokeWidth={1.8} />
          <div>
            <h1 className="brand-title">Travel Atlas</h1>
            <span className="brand-subtitle">Field Journal &amp; Visited Places</span>
          </div>
        </div>

        <div className="header-divider" />

        <div className="region-nav">
          <label className="state-select-wrap" aria-label="Select state">
            <select
              className="state-select"
              value={activeState}
              onChange={(e) => onSelectState(e.target.value)}
            >
              {states.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          <div className="region-pills" role="tablist" aria-label="Regions">
            {regionsInState.map((region) => (
              <button
                key={region.id}
                type="button"
                role="tab"
                aria-selected={region.id === activeRegionId}
                className={`region-pill ${region.id === activeRegionId ? 'is-active' : ''}`}
                onClick={() => onSelectRegion(region.id)}
              >
                {region.name}
              </button>
            ))}
            <button
              type="button"
              className="region-pill region-pill-add"
              onClick={onOpenAddRegion}
              title="Add a new state or metro region"
            >
              <PlusCircle size={13} />
              <span>Add Region</span>
            </button>
          </div>
        </div>
      </div>

      <div className="header-right">
        <div className="view-toggle" role="group" aria-label="View mode">
          <button
            type="button"
            className={`view-toggle-btn ${viewMode === 'map' ? 'is-active' : ''}`}
            onClick={() => onChangeViewMode('map')}
          >
            <MapIcon size={14} />
            <span>Atlas Map</span>
          </button>
          <button
            type="button"
            className={`view-toggle-btn ${viewMode === 'journal' ? 'is-active' : ''}`}
            onClick={() => onChangeViewMode('journal')}
          >
            <BookOpen size={14} />
            <span>Journal</span>
          </button>
        </div>

        <button
          type="button"
          className="btn-ghost"
          onClick={onOpenBackup}
          title="Import from Google Maps / Timeline or export backup JSON"
        >
          <Download size={14} />
          <span className="hide-sm">Import / Backup</span>
        </button>

        <button type="button" className="btn-primary" onClick={onOpenAddPlace}>
          <Plus size={15} />
          <span>Add Place</span>
        </button>
      </div>
    </header>
  );
}
