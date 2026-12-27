import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClaudeClient } from '../claude/client';
import { ClaudeApiError, ClaudeAuthError } from '../claude/errors';
import { ChatStore } from '../db/store';
import type { ChatRecord, SyncStatus } from '../types/chat';
import { SyncEngine } from './syncEngine';

describe('SyncEngine', () => {
  let store: ChatStore;

  beforeEach(async () => {
    store = new ChatStore();
    await store.clearAll();
  });

  afterEach(async () => {
    await store.close();
  });

  it('runs two-stage sync, resolves projects, hydrates bodies, and prunes 404 chats', async () => {
    const client = new ClaudeClient();
    vi.spyOn(client, 'listOrganizations').mockResolvedValue([
      { id: 'org-1', name: 'Personal', capabilities: ['chat'] },
    ]);
    vi.spyOn(client, 'listProjects').mockResolvedValue(new Map([['p-1', 'Research']]));
    vi.spyOn(client, 'listAllConversations').mockResolvedValue({
      items: [
        {
          id: 'c-1',
          orgId: 'org-1',
          url: 'https://claude.ai/chat/c-1',
          title: 'Active Chat',
          starred: false,
          project: { id: 'p-1' },
          updatedAt: 100_000,
        },
        {
          id: 'c-gone',
          orgId: 'org-1',
          url: 'https://claude.ai/chat/c-gone',
          title: 'Deleted Remotely',
          starred: false,
          updatedAt: 90_000,
        },
      ],
      partial: false,
      stoppedEarly: false,
    });
    vi.spyOn(client, 'hydrateChat').mockImplementation(async (chat) => {
      if (chat.id === 'c-gone') {
        throw new ClaudeApiError('Not found', { status: 404, notFound: true });
      }
      return {
        ...chat,
        indexStatus: 'indexed',
        indexedAt: Date.now(),
        turnCount: 1,
        searchBodyLower: 'hydrated body',
      };
    });

    const statuses: SyncStatus[] = [];
    let latestChats: ChatRecord[] = [];
    const removed: string[] = [];

    const engine = new SyncEngine(client, store, {
      onStatus: (s) => statuses.push(s),
      onChatsUpdated: (list) => {
        latestChats = list;
      },
      onChatHydrated: (c) => {
        latestChats = latestChats.map((x) => (x.id === c.id ? c : x));
      },
      onChatRemoved: (id) => {
        removed.push(id);
        latestChats = latestChats.filter((x) => x.id !== id);
      },
    });

    await engine.startSync();

    expect(removed).toEqual(['c-gone']);
    expect(latestChats).toHaveLength(1);
    expect(latestChats[0].project?.name).toBe('Research');
    expect(latestChats[0].indexStatus).toBe('indexed');
    expect(statuses[statuses.length - 1].phase).toBe('idle');
  });

  it('transitions to signed_out phase on ClaudeAuthError', async () => {
    const client = new ClaudeClient();
    vi.spyOn(client, 'listOrganizations').mockRejectedValue(
      new ClaudeAuthError('Cloudflare security check required', {
        status: 403,
        isCloudflareChallenge: true,
      }),
    );

    const statuses: SyncStatus[] = [];
    const engine = new SyncEngine(client, store, {
      onStatus: (s) => {
        statuses.push(s);
      },
      onChatsUpdated: () => {},
      onChatHydrated: () => {},
    });

    await engine.startSync();
    const lastStatus = statuses[statuses.length - 1];
    expect(lastStatus?.phase).toBe('signed_out');
    expect(lastStatus?.message).toContain('Cloudflare');
  });

  it('switches organizations and isolates cached chats', async () => {
    const client = new ClaudeClient();
    const orgs = [
      { id: 'org-a', name: 'Personal', capabilities: ['chat'] },
      { id: 'org-b', name: 'Team', capabilities: ['chat'] },
    ];
    vi.spyOn(client, 'listOrganizations').mockResolvedValue(orgs);
    vi.spyOn(client, 'listProjects').mockResolvedValue(new Map());
    vi.spyOn(client, 'listAllConversations').mockImplementation(async (orgId) => ({
      items: [
        {
          id: `chat-${orgId}`,
          orgId,
          url: `https://claude.ai/chat/chat-${orgId}`,
          title: `Chat for ${orgId}`,
          starred: false,
          updatedAt: 50_000,
        },
      ],
      partial: false,
      stoppedEarly: false,
    }));
    vi.spyOn(client, 'hydrateChat').mockImplementation(async (chat) => ({
      ...chat,
      indexStatus: 'indexed',
      indexedAt: Date.now(),
      turnCount: 1,
    }));

    let activeOrg = '';
    let latestChats: ChatRecord[] = [];
    const engine = new SyncEngine(client, store, {
      onStatus: () => {},
      onChatsUpdated: (list) => {
        latestChats = list;
      },
      onChatHydrated: (c) => {
        latestChats = latestChats.map((x) => (x.id === c.id ? c : x));
      },
      onOrganizationsUpdated: (_list, activeId) => {
        activeOrg = activeId;
      },
    });

    await engine.startSync();
    expect(activeOrg).toBe('org-a');
    expect(latestChats.map((c) => c.id)).toEqual(['chat-org-a']);

    await engine.selectOrganization('org-b');
    expect(activeOrg).toBe('org-b');
    expect(latestChats.map((c) => c.id)).toEqual(['chat-org-b']);
  });
});
