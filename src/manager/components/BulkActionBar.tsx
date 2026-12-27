import {
  Download,
  Star,
  StarOff,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';

interface BulkActionBarProps {
  visibleCount: number;
  totalCount: number;
  selectedCount: number;
  selectedVisibleCount: number;
  allSelectedStarred: boolean;
  busyStar: boolean;
  onToggleSelectVisible: () => void;
  onSelectAllMatching: () => void;
  onInvertVisible: () => void;
  onClearSelection: () => void;
  onBulkStar: (starred: boolean) => void;
  onBulkExport: () => void;
  onBulkDelete: () => void;
}

export function BulkActionBar({
  visibleCount,
  totalCount,
  selectedCount,
  selectedVisibleCount,
  allSelectedStarred,
  busyStar,
  onToggleSelectVisible,
  onSelectAllMatching,
  onInvertVisible,
  onClearSelection,
  onBulkStar,
  onBulkExport,
  onBulkDelete,
}: BulkActionBarProps) {
  const masterCheckboxRef = useRef<HTMLInputElement>(null);
  const allVisibleSelected = visibleCount > 0 && selectedVisibleCount === visibleCount;
  const someVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleCount;

  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  return (
    <div
      className={`bulk-bar ${selectedCount > 0 ? 'has-selection' : ''}`}
      role="region"
      aria-label="Selection and bulk actions"
    >
      <input
        ref={masterCheckboxRef}
        type="checkbox"
        className="row-checkbox"
        checked={allVisibleSelected}
        disabled={visibleCount === 0}
        onChange={onToggleSelectVisible}
        aria-label={
          allVisibleSelected
            ? 'Deselect all matching chats'
            : 'Select all matching chats'
        }
        title="Select / deselect all matching chats"
      />

      {selectedCount > 0 ? (
        <>
          <span className="bulk-count">{selectedCount} selected</span>
          {selectedVisibleCount < visibleCount && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onSelectAllMatching}
            >
              Select all {visibleCount} matching
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={onInvertVisible}
            disabled={visibleCount === 0}
            title="Invert selection across currently visible chats"
          >
            Invert
          </button>

          <div className="bulk-actions">
            <button
              type="button"
              className="btn btn-sm"
              disabled={busyStar}
              onClick={() => onBulkStar(!allSelectedStarred)}
              title={allSelectedStarred ? 'Unstar selected chats' : 'Star selected chats'}
            >
              {allSelectedStarred ? <StarOff size={14} /> : <Star size={14} />}
              {allSelectedStarred ? 'Unstar' : 'Star'}
            </button>

            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onBulkExport}
            >
              <Download size={14} />
              Export
            </button>

            <button
              type="button"
              className="btn btn-sm btn-danger-ghost"
              onClick={onBulkDelete}
            >
              <Trash2 size={14} />
              Delete
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={onClearSelection}
              title="Clear selection"
            >
              <X size={14} />
              Clear
            </button>
          </div>
        </>
      ) : (
        <>
          <span className="bulk-meta">
            Showing <strong>{visibleCount}</strong> of {totalCount}{' '}
            {totalCount === 1 ? 'chat' : 'chats'}
          </span>
          {visibleCount > 0 && (
            <div className="bulk-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={onSelectAllMatching}
              >
                Select all ({visibleCount})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
