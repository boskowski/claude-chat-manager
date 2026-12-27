import type { ClaudeClient } from '../claude/client';
import { ClaudeApiError, ClaudeAuthError } from '../claude/errors';
import type { ChatStore } from '../db/store';
import type { ChatRecord, ClaudeOrganization, SyncStatus } from '../types/chat';

export interface SyncCallbacks {
  onStatus: (status: SyncStatus) => void;
  onChatsUpdated: (chats: ChatRecord[]) => void;
  onChatHydrated: (chat: ChatRecord) => void;
  onChatRemoved?: (chatId: string) => void;
  onOrganizationsUpdated?: (
    orgs: ClaudeOrganization[],
    activeOrgId: string,
  ) => void;
}

const INDEX_CONCURRENCY = 3;

/**
 * Two-stage sync engine for Claude.ai:
 * Stage 1: Resolve active chat-capable organization, fetch conversation list + Projects,
 *          and reconcile into org-scoped IndexedDB cache.
 * Stage 2: Concurrently hydrate unindexed conversation trees while the manager tab is open.
 */
export class SyncEngine {
  private readonly client: ClaudeClient;
  private readonly store: ChatStore;
  private readonly callbacks: SyncCallbacks;

  private abortController: AbortController | null = null;
  private paused = false;
  private running = false;
  private organizations: ClaudeOrganization[] = [];
  private activeOrgId: string | null = null;
  private currentChats: ChatRecord[] = [];
  private deletedIds = new Set<string>();
  private status: SyncStatus = {
    phase: 'idle',
    totalChats: 0,
    indexedChats: 0,
    failedChats: 0,
  };

  constructor(client: ClaudeClient, store: ChatStore, callbacks: SyncCallbacks) {
    this.client = client;
    this.store = store;
    this.callbacks = callbacks;
  }

  getStatus(): SyncStatus {
    return { ...this.status };
  }

  getActiveOrgId(): string | null {
    return this.activeOrgId;
  }

  getOrganizations(): ClaudeOrganization[] {
    return [...this.organizations];
  }

  isPaused(): boolean {
    return this.paused;
  }

  isRunning(): boolean {
    return this.running;
  }

  markDeleted(ids: string[]): void {
    for (const id of ids) {
      this.deletedIds.add(id);
    }
  }

  async markPendingFullListSync(): Promise<void> {
    if (!this.activeOrgId) return;
    await this.store.setOrgMeta(this.activeOrgId, 'pendingFullListSync', true);
  }

  private emitStatus(patch: Partial<SyncStatus>): void {
    const totalChats = this.currentChats.length;
    const indexedChats = this.currentChats.filter((c) => c.indexStatus === 'indexed').length;
    const failedChats = this.currentChats.filter((c) => c.indexStatus === 'error').length;
    this.status = {
      ...this.status,
      totalChats,
      indexedChats,
      failedChats,
      ...patch,
    };
    this.callbacks.onStatus({ ...this.status });
  }

  async loadCached(orgId?: string): Promise<ChatRecord[]> {
    const resolvedOrgId =
      orgId ??
      this.activeOrgId ??
      (await this.store.getGlobalMeta<string>('selectedOrgId'));

    if (!resolvedOrgId) {
      this.currentChats = [];
      this.emitStatus({ phase: 'idle', error: undefined, message: undefined });
      this.callbacks.onChatsUpdated([]);
      return [];
    }

    this.activeOrgId = resolvedOrgId;
    const cached = await this.store.getAllChats(resolvedOrgId);
    const lastListSyncAt = await this.store.getOrgMeta<number>(
      resolvedOrgId,
      'lastListSyncAt',
    );
    const listTruncated =
      (await this.store.getOrgMeta<boolean>(resolvedOrgId, 'listTruncated')) === true;
    const listTruncatedWarning = await this.store.getOrgMeta<string>(
      resolvedOrgId,
      'listTruncatedWarning',
    );
    this.currentChats = cached;
    this.emitStatus({
      phase: 'idle',
      lastListSyncAt,
      listTruncated,
      warning: listTruncated ? listTruncatedWarning : undefined,
      error: undefined,
      message: undefined,
    });
    this.callbacks.onChatsUpdated(cached);
    return cached;
  }

  async selectOrganization(orgId: string): Promise<void> {
    this.stop();
    this.deletedIds.clear();
    this.activeOrgId = orgId;
    await this.store.setGlobalMeta('selectedOrgId', orgId);
    if (this.organizations.length > 0) {
      this.callbacks.onOrganizationsUpdated?.(this.organizations, orgId);
    }
    await this.loadCached(orgId);
    await this.startSync({ orgId });
  }

  async startSync(options?: {
    orgId?: string;
    forceFullReindex?: boolean;
    fullSync?: boolean;
  }): Promise<void> {
    this.stop();
    this.paused = false;
    this.running = true;
    const controller = new AbortController();
    this.abortController = controller;
    const { signal } = controller;

    try {
      this.emitStatus({
        phase: 'authenticating',
        message: 'Connecting to Claude session…',
        error: undefined,
      });

      const orgs = await this.client.listOrganizations(signal);
      this.organizations = orgs;

      const preferredOrgId =
        options?.orgId ??
        this.activeOrgId ??
        (await this.store.getGlobalMeta<string>('selectedOrgId'));

      const chosenOrg =
        orgs.find((o) => o.id === preferredOrgId) ?? orgs[0];
      const orgId = chosenOrg.id;
      const orgChanged = this.activeOrgId !== orgId;
      this.activeOrgId = orgId;
      await this.store.setGlobalMeta('selectedOrgId', orgId);
      this.callbacks.onOrganizationsUpdated?.(orgs, orgId);

      if (orgChanged) {
        const cachedForOrg = await this.store.getAllChats(orgId);
        this.currentChats = cachedForOrg;
        this.callbacks.onChatsUpdated(cachedForOrg);
      }

      const cachedBefore = await this.store.getAllChats(orgId);
      const hasCompletedFullListSync =
        (await this.store.getOrgMeta<boolean>(orgId, 'hasCompletedFullListSync')) === true;
      const prevTruncated =
        (await this.store.getOrgMeta<boolean>(orgId, 'listTruncated')) === true;
      const prevTruncatedWarning = await this.store.getOrgMeta<string>(
        orgId,
        'listTruncatedWarning',
      );
      const pendingFullListSync =
        (await this.store.getOrgMeta<boolean>(orgId, 'pendingFullListSync')) === true;

      const hasPriorList = hasCompletedFullListSync || prevTruncated;
      const useIncremental =
        !options?.fullSync &&
        !options?.forceFullReindex &&
        !pendingFullListSync &&
        hasPriorList &&
        cachedBefore.length > 0;

      const existingById = new Map(cachedBefore.map((c) => [c.id, c]));

      this.emitStatus({
        phase: 'listing',
        message: useIncremental ? 'Checking for new chats…' : 'Fetching full chat list…',
      });

      const [listResult, projectNames] = await Promise.all([
        this.client.listAllConversations(orgId, {
          signal,
          onPage: (count) => {
            this.emitStatus({
              phase: 'listing',
              message: useIncremental
                ? `Checking recent chats (${count} checked)…`
                : `Fetching chat list (${count} found)…`,
            });
          },
          shouldStopAfterPage: useIncremental
            ? (pageItems, allSoFar) => {
                if (pageItems.length === 0) return false;
                let pageMinTs = Infinity;
                let pageMaxTs = -Infinity;
                for (const item of pageItems) {
                  const prev = existingById.get(item.id);
                  if (!prev) return false;
                  if (prev.title !== item.title || prev.starred !== item.starred) return false;
                  if ((prev.project?.id ?? '') !== (item.project?.id ?? '')) return false;
                  if (item.updatedAt !== undefined) {
                    if (item.updatedAt > prev.updatedAt + 2000) return false;
                    if (item.updatedAt < pageMinTs) pageMinTs = item.updatedAt;
                    if (item.updatedAt > pageMaxTs) pageMaxTs = item.updatedAt;
                  }
                }
                if (!Number.isFinite(pageMinTs)) return false;

                const hasOlderCached = cachedBefore.some((c) => c.updatedAt < pageMinTs);
                if (!hasOlderCached) return false;

                const seenSoFar = new Set(allSoFar.map((i) => i.id));
                const missingInWindow = cachedBefore.some(
                  (c) =>
                    !seenSoFar.has(c.id) &&
                    c.updatedAt > pageMinTs + 60_000 &&
                    c.updatedAt <= pageMaxTs,
                );
                return !missingInWindow;
              }
            : undefined,
        }),
        this.client.listProjects(orgId, signal),
      ]);

      let nextTruncated: boolean;
      let nextWarning: string | undefined;

      if (!listResult.partial) {
        await this.store.setOrgMeta(orgId, 'hasCompletedFullListSync', true);
        await this.store.setOrgMeta(orgId, 'listTruncated', false);
        await this.store.setOrgMeta(orgId, 'listTruncatedWarning', undefined);
        await this.store.setOrgMeta(orgId, 'pendingFullListSync', false);
        nextTruncated = false;
        nextWarning = undefined;
      } else if (!listResult.stoppedEarly) {
        await this.store.setOrgMeta(orgId, 'hasCompletedFullListSync', false);
        await this.store.setOrgMeta(orgId, 'listTruncated', true);
        await this.store.setOrgMeta(orgId, 'listTruncatedWarning', listResult.warning);
        await this.store.setOrgMeta(orgId, 'pendingFullListSync', false);
        nextTruncated = true;
        nextWarning = listResult.warning;
      } else {
        nextTruncated = prevTruncated;
        nextWarning = prevTruncated ? prevTruncatedWarning : undefined;
      }

      if (options?.forceFullReindex) {
        await this.store.resetIndexStatuses(orgId);
      }

      const remoteItems = listResult.items.filter((item) => !this.deletedIds.has(item.id));
      const reconciled = await this.store.reconcileList(orgId, remoteItems, projectNames, {
        partial: listResult.partial,
      });
      this.currentChats = reconciled.filter((c) => !this.deletedIds.has(c.id));
      const lastListSyncAt = Date.now();
      this.callbacks.onChatsUpdated(this.currentChats);

      this.emitStatus({
        listTruncated: nextTruncated,
        warning: nextWarning,
      });

      await this.runIndexingQueue(signal, lastListSyncAt);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (this.paused) {
          this.emitStatus({ phase: 'paused', message: 'Indexing paused' });
        } else {
          this.emitStatus({ phase: 'idle', message: undefined });
        }
        return;
      }
      if (err instanceof ClaudeAuthError) {
        this.emitStatus({
          phase: 'signed_out',
          message: err.message,
          error: err.message,
        });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Sync failed';
      this.emitStatus({
        phase: 'error',
        message: msg,
        error: msg,
      });
    } finally {
      this.running = false;
    }
  }

  pause(): void {
    if (!this.running) return;
    this.paused = true;
    this.abortController?.abort();
    this.emitStatus({ phase: 'paused', message: 'Indexing paused' });
  }

  async resume(): Promise<void> {
    if (this.running || !this.activeOrgId) return;
    this.paused = false;
    this.running = true;
    const controller = new AbortController();
    this.abortController = controller;
    const { signal } = controller;

    try {
      const cached = await this.store.getAllChats(this.activeOrgId);
      this.currentChats = cached;
      await this.runIndexingQueue(signal, this.status.lastListSyncAt);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (this.paused) {
          this.emitStatus({ phase: 'paused', message: 'Indexing paused' });
        }
        return;
      }
      if (err instanceof ClaudeAuthError) {
        this.emitStatus({ phase: 'signed_out', message: err.message, error: err.message });
        return;
      }
      const msg = err instanceof Error ? err.message : 'Indexing failed';
      this.emitStatus({ phase: 'error', message: msg, error: msg });
    } finally {
      this.running = false;
    }
  }

  stop(): void {
    this.paused = false;
    this.abortController?.abort();
    this.abortController = null;
    this.running = false;
  }

  async ensureHydrated(chat: ChatRecord, signal?: AbortSignal): Promise<ChatRecord> {
    if (chat.indexStatus === 'indexed' && chat.turns.length > 0) {
      return chat;
    }
    try {
      const hydrated = await this.client.hydrateChat(chat, signal);
      if (this.deletedIds.has(hydrated.id)) {
        return hydrated;
      }
      await this.store.putChat(hydrated);
      const idx = this.currentChats.findIndex((c) => c.id === hydrated.id);
      if (idx !== -1) {
        this.currentChats[idx] = hydrated;
      }
      this.callbacks.onChatHydrated(hydrated);
      this.emitStatus({});
      return hydrated;
    } catch (err) {
      if (err instanceof ClaudeApiError && err.notFound) {
        await this.removeMissingChat(chat.id);
      }
      throw err;
    }
  }

  private async removeMissingChat(chatId: string): Promise<void> {
    this.deletedIds.add(chatId);
    await this.store.deleteChats([chatId]);
    this.currentChats = this.currentChats.filter((c) => c.id !== chatId);
    this.callbacks.onChatRemoved?.(chatId);
    this.emitStatus({});
  }

  syncExternalUpdate(chats: ChatRecord[]): void {
    this.currentChats = chats;
    this.emitStatus({});
  }

  private async runIndexingQueue(signal: AbortSignal, lastListSyncAt?: number): Promise<void> {
    const pending = this.currentChats
      .filter((c) => c.indexStatus !== 'indexed')
      .sort((a, b) => a.listOrder - b.listOrder);

    if (pending.length === 0) {
      this.emitStatus({
        phase: 'idle',
        lastListSyncAt,
        message: 'All chats indexed',
        error: undefined,
      });
      return;
    }

    this.emitStatus({
      phase: 'indexing',
      lastListSyncAt,
      message: `Indexing chat content (${this.currentChats.length - pending.length}/${this.currentChats.length})…`,
    });

    let cursor = 0;

    const worker = async (): Promise<void> => {
      while (cursor < pending.length) {
        if (signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const target = pending[cursor++];
        const current = this.currentChats.find((c) => c.id === target.id);
        if (!current || current.indexStatus === 'indexed') {
          continue;
        }

        try {
          const hydrated = await this.client.hydrateChat(current, signal);
          if (
            this.deletedIds.has(hydrated.id) ||
            !this.currentChats.some((c) => c.id === hydrated.id)
          ) {
            continue;
          }
          await this.store.putChat(hydrated);
          const idx = this.currentChats.findIndex((c) => c.id === hydrated.id);
          if (idx !== -1) {
            this.currentChats[idx] = hydrated;
          }
          this.callbacks.onChatHydrated(hydrated);
          const doneCount = this.currentChats.filter((c) => c.indexStatus === 'indexed').length;
          this.emitStatus({
            phase: 'indexing',
            message: `Indexing chat content (${doneCount}/${this.currentChats.length})…`,
          });
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
          if (err instanceof ClaudeAuthError) throw err;
          if (
            this.deletedIds.has(current.id) ||
            !this.currentChats.some((c) => c.id === current.id)
          ) {
            continue;
          }
          if (err instanceof ClaudeApiError && err.notFound) {
            await this.removeMissingChat(current.id);
            continue;
          }
          const errored: ChatRecord = {
            ...current,
            indexStatus: 'error',
            indexError: err instanceof Error ? err.message : 'Failed to load chat',
          };
          await this.store.putChat(errored);
          const idx = this.currentChats.findIndex((c) => c.id === errored.id);
          if (idx !== -1) {
            this.currentChats[idx] = errored;
          }
          this.callbacks.onChatHydrated(errored);
          this.emitStatus({});
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(INDEX_CONCURRENCY, pending.length) },
      () => worker(),
    );
    await Promise.all(workers);

    this.emitStatus({
      phase: 'idle',
      lastListSyncAt,
      message: 'All chats indexed',
      error: undefined,
    });
  }
}
