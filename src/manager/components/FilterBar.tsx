import {
  CheckSquare,
  Code2,
  FolderKanban,
  Layers,
  Paperclip,
  RotateCcw,
} from 'lucide-react';
import { countActiveFilters } from '../../search/filterEngine';
import type {
  DatePreset,
  FilterState,
  LengthFilter,
  SortDirection,
  SortField,
  StarredFilter,
} from '../../types/chat';

export interface ProjectOption {
  id: string;
  name: string;
  count: number;
}

export interface ModelOption {
  id: string;
  label: string;
  count: number;
}

interface FilterBarProps {
  filter: FilterState;
  projects: ProjectOption[];
  models: ModelOption[];
  selectedCount: number;
  onChangeFilter: (patch: Partial<FilterState>) => void;
  onResetFilters: () => void;
}

const SORT_OPTIONS: Array<{ value: string; label: string; field: SortField; dir: SortDirection }> = [
  { value: 'updatedAt:desc', label: 'Newest first', field: 'updatedAt', dir: 'desc' },
  { value: 'updatedAt:asc', label: 'Oldest first', field: 'updatedAt', dir: 'asc' },
  { value: 'title:asc', label: 'Title A–Z', field: 'title', dir: 'asc' },
  { value: 'title:desc', label: 'Title Z–A', field: 'title', dir: 'desc' },
  { value: 'turnCount:desc', label: 'Most turns', field: 'turnCount', dir: 'desc' },
  { value: 'turnCount:asc', label: 'Fewest turns', field: 'turnCount', dir: 'asc' },
  { value: 'wordCount:desc', label: 'Longest chats', field: 'wordCount', dir: 'desc' },
  { value: 'wordCount:asc', label: 'Shortest chats', field: 'wordCount', dir: 'asc' },
];

export function FilterBar({
  filter,
  projects,
  models,
  selectedCount,
  onChangeFilter,
  onResetFilters,
}: FilterBarProps) {
  const activeFilterCount = countActiveFilters(filter);
  const currentSortKey = `${filter.sortField}:${filter.sortDirection}`;

  return (
    <section className="filter-bar" aria-label="Chat filters">
      <select
        className="filter-select"
        aria-label="Date range"
        value={filter.datePreset}
        onChange={(e) => onChangeFilter({ datePreset: e.target.value as DatePreset })}
      >
        <option value="all">Any date</option>
        <option value="7d">Last 7 days</option>
        <option value="30d">Last 30 days</option>
        <option value="90d">Last 90 days</option>
        <option value="365d">Last year</option>
        <option value="custom">Custom range…</option>
      </select>

      {filter.datePreset === 'custom' && (
        <>
          <input
            type="date"
            className="filter-date"
            aria-label="From date"
            value={filter.dateFrom}
            onChange={(e) => onChangeFilter({ dateFrom: e.target.value })}
          />
          <span className="bulk-meta">to</span>
          <input
            type="date"
            className="filter-date"
            aria-label="To date"
            value={filter.dateTo}
            onChange={(e) => onChangeFilter({ dateTo: e.target.value })}
          />
        </>
      )}

      <select
        className="filter-select"
        aria-label="Starred filter"
        value={filter.starred}
        onChange={(e) => onChangeFilter({ starred: e.target.value as StarredFilter })}
      >
        <option value="all">All star states</option>
        <option value="starred">Starred only</option>
        <option value="unstarred">Unstarred only</option>
      </select>

      <select
        className="filter-select"
        aria-label="Conversation length"
        value={filter.length}
        onChange={(e) => onChangeFilter({ length: e.target.value as LengthFilter })}
      >
        <option value="all">Any length</option>
        <option value="single">1 turn (throwaway)</option>
        <option value="short">2–4 turns</option>
        <option value="medium">5–15 turns</option>
        <option value="long">16+ turns</option>
      </select>

      {models.length > 0 && (
        <select
          className="filter-select"
          aria-label="Filter by model"
          value={filter.model}
          onChange={(e) => onChangeFilter({ model: e.target.value })}
        >
          <option value="">All models</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} ({m.count})
            </option>
          ))}
        </select>
      )}

      <button
        type="button"
        className={`chip ${filter.hasCode ? 'active' : ''}`}
        aria-pressed={filter.hasCode}
        onClick={() => onChangeFilter({ hasCode: !filter.hasCode })}
      >
        <Code2 size={13} aria-hidden="true" />
        Code
      </button>

      <button
        type="button"
        className={`chip ${filter.hasAttachments ? 'active' : ''}`}
        aria-pressed={filter.hasAttachments}
        onClick={() => onChangeFilter({ hasAttachments: !filter.hasAttachments })}
      >
        <Paperclip size={13} aria-hidden="true" />
        Files
      </button>

      <button
        type="button"
        className={`chip ${filter.hasArtifacts ? 'active' : ''}`}
        aria-pressed={filter.hasArtifacts}
        onClick={() => onChangeFilter({ hasArtifacts: !filter.hasArtifacts })}
      >
        <Layers size={13} aria-hidden="true" />
        Artifacts
      </button>

      <button
        type="button"
        className={`chip ${filter.usesProject ? 'active' : ''}`}
        aria-pressed={filter.usesProject}
        onClick={() =>
          onChangeFilter({
            usesProject: !filter.usesProject,
            projectId: filter.usesProject ? '' : filter.projectId,
          })
        }
      >
        <FolderKanban size={13} aria-hidden="true" />
        Project
      </button>

      {projects.length > 0 && (
        <select
          className="filter-select"
          aria-label="Filter by specific Project"
          value={filter.projectId}
          onChange={(e) =>
            onChangeFilter({
              projectId: e.target.value,
              usesProject: e.target.value ? true : filter.usesProject,
            })
          }
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.count})
            </option>
          ))}
        </select>
      )}

      {(selectedCount > 0 || filter.selectedOnly) && (
        <button
          type="button"
          className={`chip ${filter.selectedOnly ? 'active' : ''}`}
          aria-pressed={filter.selectedOnly}
          onClick={() => onChangeFilter({ selectedOnly: !filter.selectedOnly })}
        >
          <CheckSquare size={13} aria-hidden="true" />
          Selected ({selectedCount})
        </button>
      )}

      {activeFilterCount > 0 && (
        <button
          type="button"
          className="btn btn-sm"
          onClick={onResetFilters}
          title="Reset all active filters"
        >
          <RotateCcw size={13} />
          Reset
        </button>
      )}

      <div className="filter-spacer" />

      <select
        className="filter-select"
        aria-label="Sort chats"
        value={currentSortKey}
        onChange={(e) => {
          const found = SORT_OPTIONS.find((o) => o.value === e.target.value);
          if (found) {
            onChangeFilter({ sortField: found.field, sortDirection: found.dir });
          }
        }}
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            Sort: {opt.label}
          </option>
        ))}
      </select>
    </section>
  );
}
