import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ParsedConversationItem } from '../claude/parser';
import { ChatStore } from './store';

describe('ChatStore (org-scoped IndexedDB)', () => {
  let store: ChatStore;

  beforeEach(async () => {
    store = new ChatStore();
    await store.clearAll();
  });

  afterEach(async () => {
    await store.close();
  });

  it('isolates cached chats and metadata per organization', async () => {
    const org1Items: ParsedConversationItem[] = [
      {
        id: 'c-1',
        orgId: 'org-1',
        url: 'https://claude.ai/chat/c-1',
        title: 'Org 1 Chat',
        starred: false,
        updatedAt: 1000,
      },
    ];
    const org2Items: ParsedConversationItem[] = [
      {
        id: 'c-2',
        orgId: 'org-2',
        url: 'https://claude.ai/chat/c-2',
        title: 'Org 2 Chat',
        starred: true,
        updatedAt: 2000,
      },
    ];

    await store.reconcileList('org-1', org1Items, new Map());
    await store.reconcileList('org-2', org2Items, new Map());

    expect((await store.getAllChats('org-1')).map((c) => c.id)).toEqual(['c-1']);
    expect((await store.getAllChats('org-2')).map((c) => c.id)).toEqual(['c-2']);

    await store.clearOrg('org-1');
    expect(await store.getAllChats('org-1')).toHaveLength(0);
    expect(await store.getAllChats('org-2')).toHaveLength(1);
  });

  it('preserves indexed bodies when updatedAt is unchanged and marks updated chats metadata_only', async () => {
    const initial: ParsedConversationItem[] = [
      {
        id: 'c-1',
        orgId: 'org-1',
        url: 'https://claude.ai/chat/c-1',
        title: 'Stable Chat',
        starred: false,
        updatedAt: 10_000,
      },
      {
        id: 'c-2',
        orgId: 'org-1',
        url: 'https://claude.ai/chat/c-2',
        title: 'Updated Chat',
        starred: false,
        updatedAt: 10_000,
      },
    ];
    const recs = await store.reconcileList('org-1', initial, new Map());
    for (const r of recs) {
      await store.putChat({
        ...r,
        indexStatus: 'indexed',
        indexedAt: 12_000,
        turnCount: 2,
        searchBodyLower: 'cached body',
      });
    }

    const refreshed: ParsedConversationItem[] = [
      { ...initial[0], starred: true },
      { ...initial[1], updatedAt: 20_000 },
    ];
    const after = await store.reconcileList('org-1', refreshed, new Map());
    const c1 = after.find((c) => c.id === 'c-1')!;
    const c2 = after.find((c) => c.id === 'c-2')!;

    expect(c1.indexStatus).toBe('indexed');
    expect(c1.starred).toBe(true);
    expect(c1.searchBodyLower).toBe('cached body');
    expect(c2.indexStatus).toBe('metadata_only');
  });

  it('preserves older chats on partial reconcile while pruning deleted chats on full reconcile', async () => {
    const items: ParsedConversationItem[] = [
      {
        id: 'new-1',
        orgId: 'org-1',
        url: 'https://claude.ai/chat/new-1',
        title: 'New',
        starred: false,
        updatedAt: 500_000,
      },
      {
        id: 'old-1',
        orgId: 'org-1',
        url: 'https://claude.ai/chat/old-1',
        title: 'Old',
        starred: false,
        updatedAt: 100_000,
      },
    ];
    await store.reconcileList('org-1', items, new Map());

    const partialRes = await store.reconcileList('org-1', [items[0]], new Map(), {
      partial: true,
    });
    expect(partialRes.map((c) => c.id).sort()).toEqual(['new-1', 'old-1']);

    const fullRes = await store.reconcileList('org-1', [items[0]], new Map(), {
      partial: false,
    });
    expect(fullRes.map((c) => c.id)).toEqual(['new-1']);
  });
});
