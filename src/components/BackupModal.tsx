import { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileJson, MapPin, Upload, X } from 'lucide-react';
import type { Place, RegionConfig } from '../types/atlas';
import { downloadBackupJson, parseBackupJson } from '../lib/backup';
import { buildBackupSnapshot } from '../lib/db';
import { GoogleImportTab } from './GoogleImportTab';

interface BackupModalProps {
  totalPlaces: number;
  customRegionCount: number;
  regions: RegionConfig[];
  activeRegion: RegionConfig;
  existingPlaces: Place[];
  onImport: (
    places: Place[],
    customRegions: RegionConfig[],
    mode: 'merge' | 'replace'
  ) => Promise<void>;
  onClose: () => void;
}

export function BackupModal({
  totalPlaces,
  customRegionCount,
  regions,
  activeRegion,
  existingPlaces,
  onImport,
  onClose,
}: BackupModalProps) {
  const [activeTab, setActiveTab] = useState<'google' | 'backup'>('google');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleExport = async () => {
    setErrorMessage(null);
    const snapshot = await buildBackupSnapshot();
    downloadBackupJson(snapshot);
    setStatusMessage(
      `Exported ${snapshot.places.length} places and ${snapshot.customRegions.length} custom regions.`
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.ok) {
        setErrorMessage(parsed.error);
        return;
      }

      await onImport(parsed.places, parsed.customRegions, importMode);
      setStatusMessage(
        `Successfully ${importMode === 'merge' ? 'merged' : 'restored'} ${parsed.places.length} places${
          parsed.customRegions.length > 0 ? ` and ${parsed.customRegions.length} custom regions` : ''
        }.`
      );
    } catch {
      setErrorMessage('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-card-lg"
        role="dialog"
        aria-modal="true"
        aria-label="Import, Backup and Sync"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="modal-kicker">DATA &amp; GOOGLE MAPS IMPORT</span>
            <h2 className="modal-title">Import, Backup &amp; Sync</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'google'}
            className={`modal-tab-btn ${activeTab === 'google' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('google')}
          >
            <MapPin size={14} /> Google Maps &amp; Timeline
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'backup'}
            className={`modal-tab-btn ${activeTab === 'backup' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('backup')}
          >
            <FileJson size={14} /> Atlas JSON Backup
          </button>
        </div>

        <div className="modal-body">
          {activeTab === 'google' ? (
            <GoogleImportTab
              regions={regions}
              activeRegion={activeRegion}
              existingPlaces={existingPlaces}
              onImportPlaces={(places) => onImport(places, [], 'merge')}
            />
          ) : (
            <>
              <div className="backup-section">
                <h3>
                  <FileJson size={15} /> Export Your Atlas
                </h3>
                <p className="field-hint">
                  Currently storing <strong>{totalPlaces}</strong> places and{' '}
                  <strong>{customRegionCount}</strong> custom regions in your browser&apos;s
                  IndexedDB.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: 8 }}
                  onClick={handleExport}
                >
                  <Download size={14} /> Download JSON Backup
                </button>
              </div>

              <div className="backup-divider" />

              <div className="backup-section">
                <h3>
                  <Upload size={15} /> Import Travel Atlas JSON
                </h3>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={importMode === 'merge' ? 'is-active' : ''}
                    onClick={() => setImportMode('merge')}
                  >
                    Merge with existing
                  </button>
                  <button
                    type="button"
                    className={importMode === 'replace' ? 'is-active' : ''}
                    onClick={() => setImportMode('replace')}
                  >
                    Replace everything
                  </button>
                </div>
                <label className="btn-secondary file-upload-btn" style={{ marginTop: 10 }}>
                  <Upload size={14} />
                  <span>Choose JSON File…</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={handleImportFile}
                  />
                </label>
              </div>

              {statusMessage && (
                <div className="backup-feedback is-success">
                  <CheckCircle2 size={15} />
                  <span>{statusMessage}</span>
                </div>
              )}

              {errorMessage && <p className="form-error">{errorMessage}</p>}

              <div className="backup-tip">
                <strong>Tip for GitHub Pages:</strong> Replace <code>public/places.json</code> in
                your repository with your exported places array and push to <code>main</code> so any
                new device loads your curated atlas automatically.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
