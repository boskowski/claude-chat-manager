import type { BatchProgress, ChatRecord, ClaudeOrganization } from '../types/chat';
import { ClaudeApiError, ClaudeAuthError } from './errors';
import {
  computeChatStats,
  formatModelLabel,
  parseConversationItem,
  parseConversationList,
  parseConversationTurns,
  parseOrganizations,
  parseProjects,
  type ParsedConversationItem,
  type RawClaudeConversationDetail,
} from './parser';

const CLAUDE_ORIGIN = 'https://claude.ai';
const LIST_PAGE_SIZE = 50;
const DELETE_BATCH_SIZE = 50;
const WRITE_CONCURRENCY = 5;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isCloudflareChallengeBody(contentType: string, bodyText: string): boolean {
  if (contentType.includes('text/html')) {
    const lower = bodyText.toLowerCase();
    if (
      lower.includes('just a moment') ||
      lower.includes('cf-browser-verification') ||
      lower.includes('challenge-platform') ||
      lower.includes('attention required')
    ) {
      return true;
    }
  }
  return false;
}

export class ClaudeClient {
  private readonly fetchImpl: typeof fetch;

  constructor(options?: { fetchImpl?: typeof fetch }) {
    this.fetchImpl = options?.fetchImpl ?? ((...args) => fetch(...args));
  }

  private async requestJson<T>(
    path: string,
    options?: {
      method?: string;
      body?: unknown;
      signal?: AbortSignal;
      maxRetries?: number;
    },
  ): Promise<T> {
    const method = options?.method ?? 'GET';
    const maxRetries = options?.maxRetries ?? 3;
    const url = `${CLAUDE_ORIGIN}${path}`;

    let attempt = 0;
    while (true) {
      if (options?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      let serializedBody: string | undefined;
      if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        serializedBody = JSON.stringify(options.body);
      }

      let res: Response;
      try {
        res = await this.fetchImpl(url, {
          method,
          credentials: 'include',
          headers,
          body: serializedBody,
          signal: options?.signal,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        if (attempt < maxRetries) {
          attempt++;
          const delay = Math.min(8000, 500 * 2 ** (attempt - 1)) + Math.random() * 250;
          await sleep(delay, options?.signal);
          continue;
        }
        throw new ClaudeApiError(
          err instanceof Error ? err.message : 'Network error connecting to claude.ai',
          { retryable: true },
        );
      }

      const contentType = res.headers.get('content-type') ?? '';
      const cfMitigated = res.headers.get('cf-mitigated') ?? '';

      if (res.status === 401 || res.status === 403 || cfMitigated === 'challenge') {
        const text = await res.text().catch(() => '');
        const isCf =
          cfMitigated === 'challenge' || isCloudflareChallengeBody(contentType, text);
        throw new ClaudeAuthError(
          isCf
            ? 'Cloudflare security check required. Open https://claude.ai in this browser profile, let it load, then click Retry sync.'
            : 'Sign in to https://claude.ai in this browser profile to sync your chats.',
          { status: res.status, isCloudflareChallenge: isCf },
        );
      }

      if (res.status === 404) {
        throw new ClaudeApiError(`Resource not found (${path})`, {
          status: 404,
          notFound: true,
        });
      }

      if (res.status === 429 || res.status >= 500) {
        if (attempt < maxRetries) {
          attempt++;
          const retryAfter = Number(res.headers.get('retry-after'));
          const baseDelay =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? Math.min(retryAfter * 1000, 15000)
              : Math.min(10000, 600 * 2 ** (attempt - 1));
          await sleep(baseDelay + Math.random() * 300, options?.signal);
          continue;
        }
        throw new ClaudeApiError(`Claude API HTTP ${res.status}`, {
          status: res.status,
          retryable: true,
        });
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new ClaudeApiError(
          `Claude API HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`,
          { status: res.status },
        );
      }

      if (res.status === 204) {
        return undefined as T;
      }

      const rawText = await res.text();
      if (!rawText.trim()) {
        return undefined as T;
      }

      if (isCloudflareChallengeBody(contentType, rawText)) {
        throw new ClaudeAuthError(
          'Cloudflare security check required. Open https://claude.ai in this browser profile, let it load, then click Retry sync.',
          { status: res.status, isCloudflareChallenge: true },
        );
      }

      try {
        return JSON.parse(rawText) as T;
      } catch {
        throw new ClaudeApiError('Unexpected non-JSON response from claude.ai', {
          status: res.status,
        });
      }
    }
  }

  async listOrganizations(signal?: AbortSignal): Promise<ClaudeOrganization[]> {
    const raw = await this.requestJson<unknown>('/api/organizations', { signal });
    const orgs = parseOrganizations(raw);
    if (orgs.length === 0) {
      throw new ClaudeAuthError(
        'No active Claude chat organization found. Sign in to https://claude.ai in this browser profile.',
      );
    }
    return orgs;
  }

  async listProjects(orgId: string, signal?: AbortSignal): Promise<Map<string, string>> {
    try {
      const raw = await this.requestJson<unknown>(
        `/api/organizations/${encodeURIComponent(orgId)}/projects?include_harmony_projects=true`,
        { signal, maxRetries: 1 },
      );
      return parseProjects(raw);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      if (err instanceof ClaudeAuthError) throw err;
      // Non-fatal: project names are supplementary metadata
      return new Map();
    }
  }

  async listAllConversations(
    orgId: string,
    options?: {
      signal?: AbortSignal;
      pageSize?: number;
      onPage?: (countSoFar: number) => void;
      shouldStopAfterPage?: (
        pageItems: ParsedConversationItem[],
        allItemsSoFar: ParsedConversationItem[],
      ) => boolean;
    },
  ): Promise<{
    items: ParsedConversationItem[];
    partial: boolean;
    stoppedEarly: boolean;
    warning?: string;
  }> {
    const pageSize = options?.pageSize ?? LIST_PAGE_SIZE;
    const all: ParsedConversationItem[] = [];
    const seen = new Set<string>();
    let offset = 0;
    let partial = false;
    let stoppedEarly = false;
    let warning: string | undefined;
    let safetyPages = 0;

    while (safetyPages < 400) {
      if (options?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      safetyPages++;

      let rawPage: unknown;
      try {
        rawPage = await this.requestJson<unknown>(
          `/api/organizations/${encodeURIComponent(orgId)}/chat_conversations?limit=${pageSize}&offset=${offset}`,
          { signal: options?.signal },
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        if (err instanceof ClaudeAuthError) throw err;
        if (all.length > 0) {
          partial = true;
          warning = `Loaded ${all.length} recent chats before Claude stopped pagination (${err instanceof Error ? err.message : 'API error'}).`;
          break;
        }
        throw err;
      }

      const pageItems = parseConversationList(rawPage, orgId);
      let added = 0;
      for (const item of pageItems) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          all.push(item);
          added++;
        }
      }

      options?.onPage?.(all.length);

      if (pageItems.length < pageSize || added === 0) {
        break;
      }

      if (options?.shouldStopAfterPage?.(pageItems, all)) {
        partial = true;
        stoppedEarly = true;
        break;
      }

      offset += pageItems.length;
    }

    return { items: all, partial, stoppedEarly, warning };
  }

  async fetchConversationDetail(
    orgId: string,
    chatId: string,
    signal?: AbortSignal,
  ): Promise<RawClaudeConversationDetail> {
    return this.requestJson<RawClaudeConversationDetail>(
      `/api/organizations/${encodeURIComponent(orgId)}/chat_conversations/${encodeURIComponent(chatId)}?tree=True&rendering_mode=messages&render_all_tools=true`,
      { signal },
    );
  }

  async hydrateChat(chat: ChatRecord, signal?: AbortSignal): Promise<ChatRecord> {
    const detail = await this.fetchConversationDetail(chat.orgId, chat.id, signal);
    const meta = parseConversationItem(detail, chat.orgId);
    const turns = parseConversationTurns(detail, chat.orgId);

    const model = meta?.model ?? chat.model;
    const modelLabel = formatModelLabel(model) ?? chat.modelLabel;

    return computeChatStats({
      ...chat,
      title: meta?.title && meta.title !== 'Untitled chat' ? meta.title : chat.title,
      starred: meta ? meta.starred : chat.starred,
      archived: meta?.archived ?? chat.archived,
      model,
      modelLabel,
      platform: meta?.platform ?? chat.platform,
      project: meta?.project
        ? {
            id: meta.project.id,
            name: meta.project.name ?? chat.project?.name,
          }
        : chat.project,
      createdAt: meta?.createdAt ?? chat.createdAt,
      updatedAt: meta?.updatedAt ?? chat.updatedAt,
      turns,
      indexStatus: 'indexed',
      indexedAt: Date.now(),
      indexError: undefined,
    });
  }

  /**
   * Bulk deletes chats via Claude's native POST /chat_conversations/delete_many
   * ({ conversation_uuids: [...] }), falling back to concurrent single DELETE calls.
   */
  async deleteConversations(
    orgId: string,
    chats: Array<{ id: string; title: string }>,
    options?: {
      signal?: AbortSignal;
      onProgress?: (progress: BatchProgress) => void;
      onDeletedIds?: (ids: string[]) => Promise<void> | void;
    },
  ): Promise<BatchProgress> {
    const progress: BatchProgress = {
      total: chats.length,
      completed: 0,
      succeeded: 0,
      failed: [],
      cancelled: false,
    };

    const emit = () => options?.onProgress?.({ ...progress, failed: [...progress.failed] });
    emit();

    const byId = new Map(chats.map((c) => [c.id, c]));

    for (let i = 0; i < chats.length; i += DELETE_BATCH_SIZE) {
      if (options?.signal?.aborted) {
        progress.cancelled = true;
        emit();
        return progress;
      }

      const chunk = chats.slice(i, i + DELETE_BATCH_SIZE);
      const uuids = chunk.map((c) => c.id);

      try {
        const res = await this.requestJson<{
          deleted?: string[];
          failed?: string[];
          failed_error_codes?: Record<string, string>;
        } | undefined>(
          `/api/organizations/${encodeURIComponent(orgId)}/chat_conversations/delete_many`,
          {
            method: 'POST',
            body: { conversation_uuids: uuids },
            signal: options?.signal,
          },
        );

        const deletedIds = Array.isArray(res?.deleted) ? res.deleted : uuids;
        const deletedSet = new Set(deletedIds);
        const failedIds = Array.isArray(res?.failed)
          ? res.failed
          : uuids.filter((id) => !deletedSet.has(id));
        const errCodes = res?.failed_error_codes ?? {};

        const validDeleted = uuids.filter((id) => deletedSet.has(id));
        progress.completed += chunk.length;
        progress.succeeded += validDeleted.length;

        for (const fid of failedIds) {
          const item = byId.get(fid);
          progress.failed.push({
            id: fid,
            title: item?.title ?? fid,
            error: errCodes[fid] ? `Delete refused (${errCodes[fid]})` : 'Delete failed',
          });
        }

        if (validDeleted.length > 0) {
          await options?.onDeletedIds?.(validDeleted);
        }
        emit();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          progress.cancelled = true;
          emit();
          return progress;
        }
        if (err instanceof ClaudeAuthError) throw err;

        // Fallback: delete items individually in parallel
        await this.deleteChunkIndividually(orgId, chunk, progress, emit, options);
        if (progress.cancelled) return progress;
      }
    }

    return progress;
  }

  private async deleteChunkIndividually(
    orgId: string,
    chunk: Array<{ id: string; title: string }>,
    progress: BatchProgress,
    emit: () => void,
    options?: {
      signal?: AbortSignal;
      onDeletedIds?: (ids: string[]) => Promise<void> | void;
    },
  ): Promise<void> {
    let cursor = 0;

    const worker = async (): Promise<void> => {
      while (cursor < chunk.length) {
        if (options?.signal?.aborted) {
          progress.cancelled = true;
          emit();
          return;
        }
        const item = chunk[cursor++];
        try {
          await this.requestJson<unknown>(
            `/api/organizations/${encodeURIComponent(orgId)}/chat_conversations/${encodeURIComponent(item.id)}`,
            {
              method: 'DELETE',
              signal: options?.signal,
            },
          );
          progress.completed++;
          progress.succeeded++;
          await options?.onDeletedIds?.([item.id]);
          emit();
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            progress.cancelled = true;
            emit();
            return;
          }
          if (err instanceof ClaudeApiError && err.notFound) {
            // Already deleted remotely
            progress.completed++;
            progress.succeeded++;
            await options?.onDeletedIds?.([item.id]);
            emit();
            continue;
          }
          progress.completed++;
          progress.failed.push({
            id: item.id,
            title: item.title,
            error: err instanceof Error ? err.message : 'Delete failed',
          });
          emit();
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(WRITE_CONCURRENCY, chunk.length) },
      () => worker(),
    );
    await Promise.all(workers);
  }

  /**
   * Stars or unstars chats via Claude's PUT /chat_conversations/{uuid}?rendering_mode=raw
   * with { is_starred: boolean }.
   */
  async setStarred(
    orgId: string,
    chats: Array<{ id: string; title: string }>,
    starred: boolean,
    signal?: AbortSignal,
  ): Promise<BatchProgress> {
    const progress: BatchProgress = {
      total: chats.length,
      completed: 0,
      succeeded: 0,
      failed: [],
      cancelled: false,
    };

    let cursor = 0;

    const worker = async (): Promise<void> => {
      while (cursor < chats.length) {
        if (signal?.aborted) {
          progress.cancelled = true;
          return;
        }
        const item = chats[cursor++];
        try {
          await this.requestJson<unknown>(
            `/api/organizations/${encodeURIComponent(orgId)}/chat_conversations/${encodeURIComponent(item.id)}?rendering_mode=raw`,
            {
              method: 'PUT',
              body: { is_starred: starred },
              signal,
            },
          );
          progress.completed++;
          progress.succeeded++;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            progress.cancelled = true;
            return;
          }
          if (err instanceof ClaudeAuthError) throw err;
          progress.completed++;
          progress.failed.push({
            id: item.id,
            title: item.title,
            error: err instanceof Error ? err.message : 'Star update failed',
          });
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(WRITE_CONCURRENCY, chats.length) },
      () => worker(),
    );
    await Promise.all(workers);

    return progress;
  }
}
