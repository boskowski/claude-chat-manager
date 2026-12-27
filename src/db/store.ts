import type { ParsedConversationItem } from '../claude/parser';
import type { ChatRecord } from '../types/chat';

const DB_NAME = 'claude-chat-manager-db';
const DB_VERSION = 1;
const STORE_CHATS = 'chats';
const STORE_META = 'meta';

interface MetaEntry {
  key: string;
  value: unknown;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        const chats = db.createObjectStore(STORE_CHATS, { keyPath: 'id' });
        chats.createIndex('orgId', 'orgId', { unique: false });
        chats.createIndex('updatedAt', 'updatedAt', { unique: false });
        chats.createIndex('indexStatus', 'indexStatus', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function txPromise(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function scopedMetaKey(orgId: string, key: string): string {
  return `org:${orgId}:${key}`;
}

export class ChatStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDatabase();
    }
    return this.dbPromise;
  }

  async getAllChats(orgId?: string): Promise<ChatRecord[]> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_CHATS, 'readonly');
    const store = tx.objectStore(STORE_CHATS);
    const records = orgId
      ? await reqPromise(store.index('orgId').getAll(orgId))
      : await reqPromise(store.getAll());
    await txPromise(tx);
    return records as ChatRecord[];
  }

  async putChat(chat: ChatRecord): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_CHATS, 'readwrite');
    tx.objectStore(STORE_CHATS).put(chat);
    await txPromise(tx);
  }

  async putChats(chats: ChatRecord[]): Promise<void> {
    if (chats.length === 0) return;
    const db = await this.getDb();
    const tx = db.transaction(STORE_CHATS, 'readwrite');
    const store = tx.objectStore(STORE_CHATS);
    for (const chat of chats) {
      store.put(chat);
    }
    await txPromise(tx);
  }

  async deleteChats(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await this.getDb();
    const tx = db.transaction(STORE_CHATS, 'readwrite');
    const store = tx.objectStore(STORE_CHATS);
    for (const id of ids) {
      store.delete(id);
    }
    await txPromise(tx);
  }

  async updateStarred(ids: string[], starred: boolean): Promise<ChatRecord[]> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_CHATS, 'readwrite');
    const store = tx.objectStore(STORE_CHATS);
    const updated: ChatRecord[] = [];

    for (const id of ids) {
      const existing = (await reqPromise(store.get(id))) as ChatRecord | undefined;
      if (existing) {
        const next: ChatRecord = { ...existing, starred };
        store.put(next);
        updated.push(next);
      }
    }
    await txPromise(tx);
    return updated;
  }

  /**
   * Reconciles the remote conversation list for an organization against IndexedDB:
   * - Preserves cached message turns if updatedAt did not advance.
   * - Marks new or updated chats as 'metadata_only' for stage-2 indexing.
   * - Removes chats deleted remotely (respecting partial pagination cutoffs).
   */
  async reconcileList(
    orgId: string,
    remoteItems: ParsedConversationItem[],
    projectNames: Map<string, string>,
    options?: { partial?: boolean },
  ): Promise<ChatRecord[]> {
    const existingList = await this.getAllChats(orgId);
    const existingById = new Map(existingList.map((c) => [c.id, c]));
    const remoteIds = new Set(remoteItems.map((r) => r.id));

    const now = Date.now();
    const nextRecords: ChatRecord[] = [];

    remoteItems.forEach((item, index) => {
      const prev = existingById.get(item.id);
      const resolvedProject = item.project
        ? {
            id: item.project.id,
            name: item.project.name ?? projectNames.get(item.project.id) ?? prev?.project?.name,
          }
        : undefined;

      const effectiveUpdatedAt =
        item.updatedAt ?? prev?.updatedAt ?? now - index * 1000;

      const remoteAdvanced =
        prev !== undefined &&
        item.updatedAt !== undefined &&
        prev.indexedAt !== undefined &&
        item.updatedAt > prev.updatedAt + 2000;

      if (prev && prev.indexStatus === 'indexed' && !remoteAdvanced) {
        nextRecords.push({
          ...prev,
          orgId,
          title: item.title,
          starred: item.starred,
          archived: item.archived,
          model: item.model ?? prev.model,
          modelLabel: item.modelLabel ?? prev.modelLabel,
          platform: item.platform ?? prev.platform,
          project: resolvedProject,
          updatedAt: Math.max(prev.updatedAt, effectiveUpdatedAt),
          listOrder: index,
        });
      } else {
        nextRecords.push({
          id: item.id,
          orgId,
          url: item.url,
          title: item.title,
          starred: item.starred,
          archived: item.archived,
          model: item.model ?? prev?.model,
          modelLabel: item.modelLabel ?? prev?.modelLabel,
          platform: item.platform ?? prev?.platform,
          project: resolvedProject,
          createdAt: item.createdAt ?? prev?.createdAt ?? effectiveUpdatedAt,
          updatedAt: effectiveUpdatedAt,
          listOrder: index,
          indexStatus: 'metadata_only',
          indexedAt: prev?.indexedAt,
          indexError: undefined,
          turns: prev?.turns ?? [],
          turnCount: prev?.turnCount ?? 0,
          wordCount: prev?.wordCount ?? 0,
          charCount: prev?.charCount ?? item.title.length,
          hasCodeBlocks: prev?.hasCodeBlocks ?? false,
          hasAttachments: prev?.hasAttachments ?? false,
          hasArtifacts: prev?.hasArtifacts ?? false,
          hasThinking: prev?.hasThinking ?? false,
          hasToolCalls: prev?.hasToolCalls ?? false,
          searchBodyLower: prev?.searchBodyLower ?? '',
        });
      }
    });

    const preservedOlder: ChatRecord[] = [];
    const removedIds: string[] = [];

    if (options?.partial) {
      let oldestFetchedTs: number | undefined;
      for (const item of remoteItems) {
        if (item.updatedAt !== undefined) {
          if (oldestFetchedTs === undefined || item.updatedAt < oldestFetchedTs) {
            oldestFetchedTs = item.updatedAt;
          }
        }
      }

      const CUTOFF_MARGIN_MS = 60_000;
      let nextOrder = nextRecords.length;
      for (const existing of existingList) {
        if (!remoteIds.has(existing.id)) {
          const definitelyDeletedRecent =
            oldestFetchedTs !== undefined &&
            existing.updatedAt > oldestFetchedTs + CUTOFF_MARGIN_MS;

          if (definitelyDeletedRecent) {
            removedIds.push(existing.id);
          } else {
            preservedOlder.push({ ...existing, listOrder: nextOrder++ });
          }
        }
      }
    } else {
      for (const existing of existingList) {
        if (!remoteIds.has(existing.id)) {
          removedIds.push(existing.id);
        }
      }
    }

    const db = await this.getDb();
    const tx = db.transaction([STORE_CHATS, STORE_META], 'readwrite');
    const chatStore = tx.objectStore(STORE_CHATS);
    const metaStore = tx.objectStore(STORE_META);

    for (const id of removedIds) {
      chatStore.delete(id);
    }
    for (const rec of nextRecords) {
      chatStore.put(rec);
    }
    metaStore.put({
      key: scopedMetaKey(orgId, 'lastListSyncAt'),
      value: now,
    } satisfies MetaEntry);
    await txPromise(tx);

    return [...nextRecords, ...preservedOlder];
  }

  async getGlobalMeta<T>(key: string): Promise<T | undefined> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_META, 'readonly');
    const res = (await reqPromise(tx.objectStore(STORE_META).get(key))) as
      | MetaEntry
      | undefined;
    await txPromise(tx);
    return res?.value as T | undefined;
  }

  async setGlobalMeta(key: string, value: unknown): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key, value } satisfies MetaEntry);
    await txPromise(tx);
  }

  async getOrgMeta<T>(orgId: string, key: string): Promise<T | undefined> {
    return this.getGlobalMeta<T>(scopedMetaKey(orgId, key));
  }

  async setOrgMeta(orgId: string, key: string, value: unknown): Promise<void> {
    return this.setGlobalMeta(scopedMetaKey(orgId, key), value);
  }

  async resetIndexStatuses(orgId: string): Promise<ChatRecord[]> {
    const all = await this.getAllChats(orgId);
    const reset = all.map((c) => ({
      ...c,
      indexStatus: 'metadata_only' as const,
      indexError: undefined,
    }));
    await this.putChats(reset);
    return reset;
  }

  async clearOrg(orgId: string): Promise<void> {
    const existing = await this.getAllChats(orgId);
    const db = await this.getDb();
    const tx = db.transaction([STORE_CHATS, STORE_META], 'readwrite');
    const chatStore = tx.objectStore(STORE_CHATS);
    for (const chat of existing) {
      chatStore.delete(chat.id);
    }
    const metaStore = tx.objectStore(STORE_META);
    const allMeta = (await reqPromise(metaStore.getAll())) as MetaEntry[];
    const prefix = `org:${orgId}:`;
    for (const entry of allMeta) {
      if (entry.key.startsWith(prefix)) {
        metaStore.delete(entry.key);
      }
    }
    await txPromise(tx);
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction([STORE_CHATS, STORE_META], 'readwrite');
    tx.objectStore(STORE_CHATS).clear();
    tx.objectStore(STORE_META).clear();
    await txPromise(tx);
  }

  async close(): Promise<void> {
    if (this.dbPromise) {
      const db = await this.dbPromise;
      db.close();
      this.dbPromise = null;
    }
  }
}
