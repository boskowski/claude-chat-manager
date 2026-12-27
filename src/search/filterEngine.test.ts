import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTER_STATE } from '../types/chat';
import { createDemoChats } from '../utils/demoData';
import { countActiveFilters, filterAndSortChats } from './filterEngine';

describe('filterAndSortChats', () => {
  const chats = createDemoChats();

  it('filters by starred, model, project, artifacts, and searches inside artifacts and pasted logs', () => {
    const starredRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, starred: 'starred' },
      new Set(),
    );
    expect(starredRes.items).toHaveLength(2);

    const modelRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, model: 'claude-opus-5-6' },
      new Set(),
    );
    expect(modelRes.items).toHaveLength(2);

    const artifactRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, hasArtifacts: true },
      new Set(),
    );
    expect(artifactRes.items).toHaveLength(2);

    const projectRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, projectId: 'proj-eng' },
      new Set(),
    );
    expect(projectRes.items).toHaveLength(2);

    // Search inside pasted attachment extractedContent
    const logRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, query: 'lock_wait_timeout' },
      new Set(),
    );
    expect(logRes.items).toHaveLength(1);
    expect(logRes.items[0].snippet).toContain('lock_wait_timeout');

    // Search inside Artifact code
    const artQueryRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, query: 'putBatch' },
      new Set(),
    );
    expect(artQueryRes.items).toHaveLength(1);
    expect(artQueryRes.items[0].snippet).toContain('putBatch');
  });

  it('handles exact phrases, exclusions, regex errors, and active filter counts', () => {
    const phraseRes = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, query: '"summary table" -Wayland' },
      new Set(),
    );
    expect(phraseRes.items).toHaveLength(1);

    const badRegex = filterAndSortChats(
      chats,
      { ...DEFAULT_FILTER_STATE, query: '[unclosed', regexMode: true },
      new Set(),
    );
    expect(badRegex.parsedQuery.regexError).toBeTruthy();

    expect(
      countActiveFilters({
        ...DEFAULT_FILTER_STATE,
        starred: 'starred',
        hasArtifacts: true,
        model: 'claude-opus-5-6',
      }),
    ).toBe(3);
  });
});
