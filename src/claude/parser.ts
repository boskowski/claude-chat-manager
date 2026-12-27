import type {
  ChatArtifact,
  ChatAttachment,
  ChatCitation,
  ChatProjectInfo,
  ChatRecord,
  ChatToolCall,
  ChatTurn,
  ClaudeOrganization,
} from '../types/chat';

const CLAUDE_ORIGIN = 'https://claude.ai';
const ROOT_SENTINEL_UUID = '00000000-0000-4000-8000-000000000000';

export interface ParsedConversationItem {
  id: string;
  orgId: string;
  url: string;
  title: string;
  starred: boolean;
  archived?: boolean;
  model?: string;
  modelLabel?: string;
  platform?: string;
  project?: ChatProjectInfo;
  createdAt?: number;
  updatedAt?: number;
}

interface RawClaudeOrg {
  uuid?: unknown;
  name?: unknown;
  capabilities?: unknown;
}

interface RawClaudeProject {
  uuid?: unknown;
  name?: unknown;
}

interface RawClaudeConversation {
  uuid?: unknown;
  name?: unknown;
  summary?: unknown;
  model?: unknown;
  platform?: unknown;
  is_starred?: unknown;
  is_archived?: unknown;
  project_uuid?: unknown;
  project?: { uuid?: unknown; name?: unknown } | null;
  created_at?: unknown;
  updated_at?: unknown;
}

interface RawClaudeCitation {
  url?: unknown;
  title?: unknown;
  metadata?: {
    site_domain?: unknown;
    site_name?: unknown;
  };
  sources?: Array<{
    url?: unknown;
    title?: unknown;
  }>;
}

interface RawClaudeContentBlock {
  type?: unknown;
  text?: unknown;
  thinking?: unknown;
  summaries?: Array<{ summary?: unknown }>;
  citations?: RawClaudeCitation[];
  id?: unknown;
  name?: unknown;
  message?: unknown;
  input?: Record<string, unknown>;
  tool_use_id?: unknown;
  content?: unknown;
  is_error?: unknown;
  file_uuid?: unknown;
}

interface RawClaudeAttachment {
  id?: unknown;
  file_name?: unknown;
  file_type?: unknown;
  file_size?: unknown;
  extracted_content?: unknown;
}

interface RawClaudeFile {
  uuid?: unknown;
  file_uuid?: unknown;
  file_name?: unknown;
  file_kind?: unknown;
  media_type?: unknown;
  size_bytes?: unknown;
  preview_url?: unknown;
  thumbnail_url?: unknown;
}

export interface RawClaudeMessage {
  uuid?: unknown;
  sender?: unknown;
  index?: unknown;
  text?: unknown;
  content?: RawClaudeContentBlock[];
  attachments?: RawClaudeAttachment[];
  files?: RawClaudeFile[];
  files_v2?: RawClaudeFile[];
  parent_message_uuid?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface RawClaudeConversationDetail extends RawClaudeConversation {
  current_leaf_message_uuid?: unknown;
  chat_messages?: RawClaudeMessage[];
}

export function parseIsoTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}

export function formatModelLabel(rawModel?: string): string | undefined {
  if (!rawModel || !rawModel.trim()) return undefined;
  const trimmed = rawModel.trim();
  // Strip trailing 8-digit release date (e.g. -20251001)
  const clean = trimmed.replace(/-\d{8}$/, '');
  const lower = clean.toLowerCase();

  // Pattern: claude-<family>-<major>(-<minor>)? (e.g. claude-opus-5-6, claude-fable-5)
  const modernMatch = lower.match(/^claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d+))?/);
  if (modernMatch) {
    const family = modernMatch[1][0].toUpperCase() + modernMatch[1].slice(1);
    const ver = modernMatch[3] ? `${modernMatch[2]}.${modernMatch[3]}` : modernMatch[2];
    return `${family} ${ver}`;
  }

  // Pattern: claude-<major>(-<minor>)?-<family> (e.g. claude-3-5-sonnet, claude-3-opus)
  const legacyMatch = lower.match(/^claude-(\d+)(?:-(\d+))?-(opus|sonnet|haiku|instant)/);
  if (legacyMatch) {
    const family = legacyMatch[3][0].toUpperCase() + legacyMatch[3].slice(1);
    const ver = legacyMatch[2] ? `${legacyMatch[1]}.${legacyMatch[2]}` : legacyMatch[1];
    return `${family} ${ver}`;
  }

  return trimmed.replace(/^claude-/i, '');
}

export function resolveClaudeUrl(pathOrUrl: unknown): string | undefined {
  if (typeof pathOrUrl !== 'string' || !pathOrUrl.trim()) return undefined;
  const s = pathOrUrl.trim();
  if (s.startsWith('https://claude.ai/')) return s;
  if (s.startsWith('/')) return `${CLAUDE_ORIGIN}${s}`;
  return undefined;
}

export function parseOrganizations(raw: unknown): ClaudeOrganization[] {
  if (!Array.isArray(raw)) return [];
  const result: ClaudeOrganization[] = [];
  for (const item of raw as RawClaudeOrg[]) {
    if (!item || typeof item.uuid !== 'string' || !item.uuid) continue;
    const capabilities = Array.isArray(item.capabilities)
      ? item.capabilities.filter((c): c is string => typeof c === 'string')
      : [];
    // Filter out API-only organizations; keep chat-capable orgs
    if (capabilities.length > 0 && !capabilities.includes('chat')) {
      continue;
    }
    result.push({
      id: item.uuid,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : item.uuid,
      capabilities,
    });
  }
  return result;
}

export function parseProjects(raw: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(raw)) return map;
  for (const item of raw as RawClaudeProject[]) {
    if (!item || typeof item.uuid !== 'string' || !item.uuid) continue;
    if (typeof item.name === 'string' && item.name.trim()) {
      map.set(item.uuid, item.name.trim());
    }
  }
  return map;
}

export function parseConversationItem(
  raw: RawClaudeConversation,
  orgId: string,
): ParsedConversationItem | null {
  if (!raw || typeof raw.uuid !== 'string' || !raw.uuid) return null;
  const id = raw.uuid;
  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  const rawSummary = typeof raw.summary === 'string' ? raw.summary.trim() : '';
  const title = rawName || rawSummary || 'Untitled chat';

  const model = typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : undefined;
  const platform =
    typeof raw.platform === 'string' && raw.platform.trim() ? raw.platform.trim() : undefined;

  let project: ChatProjectInfo | undefined;
  if (raw.project && typeof raw.project.uuid === 'string' && raw.project.uuid) {
    project = {
      id: raw.project.uuid,
      name:
        typeof raw.project.name === 'string' && raw.project.name.trim()
          ? raw.project.name.trim()
          : undefined,
    };
  } else if (typeof raw.project_uuid === 'string' && raw.project_uuid) {
    project = { id: raw.project_uuid };
  }

  return {
    id,
    orgId,
    url: `${CLAUDE_ORIGIN}/chat/${id}`,
    title,
    starred: raw.is_starred === true,
    archived: raw.is_archived === true ? true : undefined,
    model,
    modelLabel: formatModelLabel(model),
    platform,
    project,
    createdAt: parseIsoTimestamp(raw.created_at),
    updatedAt: parseIsoTimestamp(raw.updated_at),
  };
}

export function parseConversationList(raw: unknown, orgId: string): ParsedConversationItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ParsedConversationItem[] = [];
  for (const entry of raw as RawClaudeConversation[]) {
    const parsed = parseConversationItem(entry, orgId);
    if (parsed) items.push(parsed);
  }
  return items;
}

/**
 * Walks parent_message_uuid backwards from current_leaf_message_uuid to root,
 * matching the active conversation branch displayed in claude.ai.
 */
export function selectActiveBranch(
  messages: RawClaudeMessage[],
  currentLeafUuid?: string | null,
): RawClaudeMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];

  const byId = new Map<string, RawClaudeMessage>();
  for (const msg of messages) {
    if (typeof msg.uuid === 'string' && msg.uuid) {
      byId.set(msg.uuid, msg);
    }
  }

  if (currentLeafUuid && byId.has(currentLeafUuid)) {
    const chain: RawClaudeMessage[] = [];
    const visited = new Set<string>();
    let cursor: string | undefined = currentLeafUuid;

    while (cursor && cursor !== ROOT_SENTINEL_UUID && !visited.has(cursor)) {
      const node = byId.get(cursor);
      if (!node) break;
      visited.add(cursor);
      chain.push(node);
      cursor =
        typeof node.parent_message_uuid === 'string' && node.parent_message_uuid
          ? node.parent_message_uuid
          : undefined;
    }

    if (chain.length > 0) {
      return chain.reverse();
    }
  }

  // Fallback when current_leaf_message_uuid is absent: sort chronologically by index / created_at
  return [...messages].sort((a, b) => {
    const idxA = typeof a.index === 'number' ? a.index : Number.MAX_SAFE_INTEGER;
    const idxB = typeof b.index === 'number' ? b.index : Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return (parseIsoTimestamp(a.created_at) ?? 0) - (parseIsoTimestamp(b.created_at) ?? 0);
  });
}

function extractCitationsFromBlock(
  citations: RawClaudeCitation[] | undefined,
  seenUrls: Set<string>,
  target: ChatCitation[],
): void {
  if (!Array.isArray(citations)) return;
  for (const cite of citations) {
    const candidates: Array<{ url?: string; title?: string; domain?: string }> = [];
    if (typeof cite.url === 'string' && cite.url.startsWith('http')) {
      candidates.push({
        url: cite.url,
        title: typeof cite.title === 'string' ? cite.title : undefined,
        domain:
          typeof cite.metadata?.site_domain === 'string'
            ? cite.metadata.site_domain
            : undefined,
      });
    } else if (Array.isArray(cite.sources)) {
      for (const s of cite.sources) {
        if (typeof s.url === 'string' && s.url.startsWith('http')) {
          candidates.push({
            url: s.url,
            title: typeof s.title === 'string' ? s.title : undefined,
          });
        }
      }
    }

    for (const c of candidates) {
      if (!c.url || seenUrls.has(c.url)) continue;
      seenUrls.add(c.url);
      let domain = c.domain;
      if (!domain) {
        try {
          domain = new URL(c.url).hostname.replace(/^www\./, '');
        } catch {
          domain = undefined;
        }
      }
      target.push({
        url: c.url,
        title: c.title?.trim() || domain || c.url,
        domain,
      });
    }
  }
}

function extractToolResultText(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  const pieces: string[] = [];
  for (const item of content) {
    if (typeof item === 'string') {
      pieces.push(item);
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      if (typeof obj.text === 'string' && obj.text.trim()) {
        pieces.push(obj.text.trim());
      } else if (typeof obj.title === 'string' && typeof obj.url === 'string') {
        pieces.push(`${obj.title} (${obj.url})`);
      }
    }
  }
  return pieces.join('\n').trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trimEnd()}…`;
}

function guessLanguageFromArtifactType(type?: string, content?: string): string | undefined {
  if (type) {
    const lower = type.toLowerCase();
    if (lower.includes('react') || lower.includes('tsx')) return 'tsx';
    if (lower.includes('html')) return 'html';
    if (lower.includes('svg')) return 'svg';
    if (lower.includes('mermaid')) return 'mermaid';
    if (lower.includes('markdown')) return 'markdown';
    if (lower.includes('json')) return 'json';
    if (lower.includes('css')) return 'css';
    if (lower.includes('javascript')) return 'javascript';
    if (lower.includes('typescript')) return 'typescript';
    if (lower.includes('python')) return 'python';
  }
  if (content && content.trimStart().startsWith('<svg')) return 'svg';
  if (content && content.trimStart().startsWith('<!doctype html')) return 'html';
  return undefined;
}

function buildToolCallSummary(
  name: string,
  message: unknown,
  input?: Record<string, unknown>,
): string | undefined {
  if (typeof message === 'string' && message.trim()) {
    return truncateText(message.trim(), 120);
  }
  if (!input) return undefined;
  const preferredKeys = ['query', 'url', 'command', 'path', 'file_path', 'description', 'title'];
  for (const key of preferredKeys) {
    const v = input[key];
    if (typeof v === 'string' && v.trim()) {
      return truncateText(v.trim(), 120);
    }
  }
  if (name) return undefined;
  return undefined;
}

function extractFilesFromMessage(
  msg: RawClaudeMessage,
  orgId: string,
): ChatAttachment[] {
  const out: ChatAttachment[] = [];
  const seenFileUuids = new Set<string>();

  const rawFiles = [...(msg.files ?? []), ...(msg.files_v2 ?? [])];
  for (const f of rawFiles) {
    const fileUuid =
      typeof f.file_uuid === 'string'
        ? f.file_uuid
        : typeof f.uuid === 'string'
          ? f.uuid
          : undefined;
    if (fileUuid && seenFileUuids.has(fileUuid)) continue;
    if (fileUuid) seenFileUuids.add(fileUuid);

    const isImage =
      f.file_kind === 'image' ||
      (typeof f.media_type === 'string' && f.media_type.startsWith('image/'));

    const url =
      resolveClaudeUrl(f.preview_url) ??
      resolveClaudeUrl(f.thumbnail_url) ??
      (isImage && fileUuid ? `${CLAUDE_ORIGIN}/api/${orgId}/files/${fileUuid}/preview` : undefined);

    out.push({
      url,
      title: typeof f.file_name === 'string' && f.file_name.trim() ? f.file_name.trim() : 'File',
      mimeType: typeof f.media_type === 'string' ? f.media_type : undefined,
      kind: isImage ? 'image' : 'file',
      fileUuid,
      sizeBytes: typeof f.size_bytes === 'number' ? f.size_bytes : undefined,
    });
  }

  // Check content image blocks referencing file_uuid not already in files[]
  if (Array.isArray(msg.content)) {
    for (const blk of msg.content) {
      if (blk.type === 'image' && typeof blk.file_uuid === 'string' && blk.file_uuid) {
        if (seenFileUuids.has(blk.file_uuid)) continue;
        seenFileUuids.add(blk.file_uuid);
        out.push({
          url: `${CLAUDE_ORIGIN}/api/${orgId}/files/${blk.file_uuid}/preview`,
          title: 'Image',
          kind: 'image',
          fileUuid: blk.file_uuid,
        });
      }
    }
  }

  // Pasted text / document attachments
  if (Array.isArray(msg.attachments)) {
    for (const att of msg.attachments) {
      const extracted =
        typeof att.extracted_content === 'string' ? att.extracted_content : undefined;
      const name =
        typeof att.file_name === 'string' && att.file_name.trim()
          ? att.file_name.trim()
          : 'Pasted text';
      out.push({
        title: name,
        mimeType: typeof att.file_type === 'string' ? att.file_type : 'txt',
        kind: 'pasted_text',
        sizeBytes: typeof att.file_size === 'number' ? att.file_size : extracted?.length,
        extractedContent: extracted,
      });
    }
  }

  return out;
}

function extractHumanText(msg: RawClaudeMessage): string {
  if (Array.isArray(msg.content) && msg.content.length > 0) {
    const texts: string[] = [];
    for (const blk of msg.content) {
      if (blk.type === 'text' && typeof blk.text === 'string' && blk.text.trim()) {
        texts.push(blk.text.trim());
      }
    }
    if (texts.length > 0) return texts.join('\n\n');
  }
  return typeof msg.text === 'string' ? msg.text.trim() : '';
}

interface ParsedAssistantMessage {
  modelText: string;
  thinkingText?: string;
  thinkingIsSummary?: boolean;
  modelImages: ChatAttachment[];
  artifacts: ChatArtifact[];
  toolCalls: ChatToolCall[];
  citations: ChatCitation[];
}

function parseAssistantMessage(
  msg: RawClaudeMessage,
  orgId: string,
  priorArtifactsById: Map<string, ChatArtifact>,
): ParsedAssistantMessage {
  const textParts: string[] = [];
  const rawThinkParts: string[] = [];
  const summaryThinkParts: string[] = [];
  const modelImages: ChatAttachment[] = [];
  const artifacts: ChatArtifact[] = [];
  const toolCalls: ChatToolCall[] = [];
  const citations: ChatCitation[] = [];
  const seenCitationUrls = new Set<string>();
  const seenImageUuids = new Set<string>();

  const blocks = Array.isArray(msg.content) ? msg.content : [];

  // Pre-index tool_result blocks by tool_use_id
  const toolResults = new Map<string, { text: string; isError: boolean }>();
  for (const blk of blocks) {
    if (blk.type === 'tool_result' && typeof blk.tool_use_id === 'string') {
      toolResults.set(blk.tool_use_id, {
        text: extractToolResultText(blk.content),
        isError: blk.is_error === true,
      });
    }
  }

  for (const blk of blocks) {
    if (!blk || typeof blk.type !== 'string') continue;

    if (blk.type === 'text') {
      if (typeof blk.text === 'string' && blk.text.trim()) {
        textParts.push(blk.text.trim());
      }
      extractCitationsFromBlock(blk.citations, seenCitationUrls, citations);
      continue;
    }

    if (blk.type === 'thinking') {
      if (typeof blk.thinking === 'string' && blk.thinking.trim()) {
        rawThinkParts.push(blk.thinking.trim());
      } else if (Array.isArray(blk.summaries) && blk.summaries.length > 0) {
        for (const s of blk.summaries) {
          if (typeof s?.summary === 'string' && s.summary.trim()) {
            summaryThinkParts.push(`- ${s.summary.trim()}`);
          }
        }
      }
      continue;
    }

    if (blk.type === 'image' && typeof blk.file_uuid === 'string' && blk.file_uuid) {
      if (!seenImageUuids.has(blk.file_uuid)) {
        seenImageUuids.add(blk.file_uuid);
        modelImages.push({
          url: `${CLAUDE_ORIGIN}/api/${orgId}/files/${blk.file_uuid}/preview`,
          title: 'Image',
          kind: 'image',
          fileUuid: blk.file_uuid,
        });
      }
      continue;
    }

    if (blk.type === 'tool_use') {
      const toolName = typeof blk.name === 'string' ? blk.name : 'tool';
      const input = blk.input && typeof blk.input === 'object' ? blk.input : undefined;
      const toolId = typeof blk.id === 'string' ? blk.id : undefined;
      const pairedResult = toolId ? toolResults.get(toolId) : undefined;

      // 1. Classic Claude Artifacts tool ("artifacts")
      if (toolName === 'artifacts' && input) {
        const command = typeof input.command === 'string' ? input.command : 'create';
        const artId = typeof input.id === 'string' ? input.id : undefined;
        const title =
          typeof input.title === 'string' && input.title.trim()
            ? input.title.trim()
            : artId || 'Artifact';
        const type = typeof input.type === 'string' ? input.type : undefined;
        const explicitLang = typeof input.language === 'string' ? input.language : undefined;

        if (command === 'update' && typeof input.old_str === 'string' && typeof input.new_str === 'string') {
          const prev = artId ? priorArtifactsById.get(artId) : undefined;
          const updatedContent = prev
            ? prev.content.replace(input.old_str, input.new_str)
            : input.new_str;
          const art: ChatArtifact = {
            id: artId,
            title: prev?.title ?? title,
            type: prev?.type ?? type,
            language: prev?.language ?? explicitLang ?? guessLanguageFromArtifactType(type, updatedContent),
            content: updatedContent,
            sourceTool: toolName,
          };
          artifacts.push(art);
          if (artId) priorArtifactsById.set(artId, art);
        } else {
          const content = typeof input.content === 'string' ? input.content : '';
          const art: ChatArtifact = {
            id: artId,
            title,
            type,
            language: explicitLang ?? guessLanguageFromArtifactType(type, content),
            content,
            sourceTool: toolName,
          };
          artifacts.push(art);
          if (artId) priorArtifactsById.set(artId, art);
        }
        continue;
      }

      // 2. Modern Artifact tool ("Artifact")
      if (toolName === 'Artifact' && input) {
        const url = typeof input.url === 'string' ? input.url : undefined;
        const action = typeof input.action === 'string' ? input.action : undefined;
        const title =
          typeof input.title === 'string' && input.title.trim()
            ? input.title.trim()
            : action
              ? `Artifact (${action})`
              : 'Artifact';
        const content =
          typeof input.content === 'string' && input.content.trim()
            ? input.content
            : pairedResult?.text || (url ? `Artifact link: ${url}` : '');
        const type = typeof input.type === 'string' ? input.type : undefined;
        artifacts.push({
          id: toolId,
          title,
          type,
          language: guessLanguageFromArtifactType(type, content),
          content,
          url,
          sourceTool: toolName,
        });
        continue;
      }

      // 3. Inline visual widget tool ("visualize:show_widget")
      if (toolName === 'visualize:show_widget' && input) {
        const title =
          typeof input.title === 'string' && input.title.trim()
            ? input.title.trim()
            : 'Visual Widget';
        const widgetCode = typeof input.widget_code === 'string' ? input.widget_code : '';
        artifacts.push({
          id: toolId,
          title,
          type: 'widget',
          language: guessLanguageFromArtifactType('widget', widgetCode) ?? 'html',
          content: widgetCode,
          sourceTool: toolName,
        });
        continue;
      }

      // 4. All other tool calls -> compact collapsible tool call entry
      const inputJson = input ? JSON.stringify(input) : '';
      toolCalls.push({
        id: toolId,
        name: toolName,
        summary: buildToolCallSummary(toolName, blk.message, input),
        inputPreview: inputJson && inputJson !== '{}' ? truncateText(inputJson, 360) : undefined,
        outputPreview: pairedResult?.text ? truncateText(pairedResult.text, 420) : undefined,
        isError: pairedResult?.isError || undefined,
      });
    }
  }

  // Fallback to msg.text if content array had no text blocks
  let modelText = textParts.join('\n\n');
  if (!modelText && typeof msg.text === 'string' && msg.text.trim()) {
    modelText = msg.text.trim();
  }

  // Also include assistant message files if any are images
  for (const f of extractFilesFromMessage(msg, orgId)) {
    if (f.kind === 'image' && (!f.fileUuid || !seenImageUuids.has(f.fileUuid))) {
      if (f.fileUuid) seenImageUuids.add(f.fileUuid);
      modelImages.push(f);
    }
  }

  let thinkingText: string | undefined;
  let thinkingIsSummary: boolean | undefined;
  if (rawThinkParts.length > 0) {
    thinkingText = rawThinkParts.join('\n\n');
    thinkingIsSummary = false;
  } else if (summaryThinkParts.length > 0) {
    thinkingText = summaryThinkParts.join('\n');
    thinkingIsSummary = true;
  }

  return {
    modelText,
    thinkingText,
    thinkingIsSummary,
    modelImages,
    artifacts,
    toolCalls,
    citations,
  };
}

export function parseConversationTurns(
  detail: RawClaudeConversationDetail,
  orgId: string,
): ChatTurn[] {
  const activeMessages = selectActiveBranch(
    detail.chat_messages ?? [],
    typeof detail.current_leaf_message_uuid === 'string'
      ? detail.current_leaf_message_uuid
      : undefined,
  );

  const turns: ChatTurn[] = [];
  const priorArtifactsById = new Map<string, ChatArtifact>();
  let pendingTurn: ChatTurn | null = null;

  for (let i = 0; i < activeMessages.length; i++) {
    const msg = activeMessages[i];
    const sender = typeof msg.sender === 'string' ? msg.sender.toLowerCase() : '';
    const msgId = typeof msg.uuid === 'string' && msg.uuid ? msg.uuid : `msg-${i}`;
    const ts = parseIsoTimestamp(msg.created_at) ?? parseIsoTimestamp(msg.updated_at);

    if (sender === 'human' || sender === 'user') {
      if (pendingTurn) {
        turns.push(pendingTurn);
      }
      pendingTurn = {
        id: msgId,
        userText: extractHumanText(msg),
        modelText: '',
        timestamp: ts,
        userAttachments: extractFilesFromMessage(msg, orgId),
        modelImages: [],
        artifacts: [],
        toolCalls: [],
        citations: [],
      };
    } else if (sender === 'assistant' || sender === 'model') {
      const parsed = parseAssistantMessage(msg, orgId, priorArtifactsById);
      if (pendingTurn && !pendingTurn.modelText && pendingTurn.artifacts.length === 0 && pendingTurn.toolCalls.length === 0) {
        pendingTurn.modelText = parsed.modelText;
        pendingTurn.thinkingText = parsed.thinkingText;
        pendingTurn.thinkingIsSummary = parsed.thinkingIsSummary;
        pendingTurn.modelImages = parsed.modelImages;
        pendingTurn.artifacts = parsed.artifacts;
        pendingTurn.toolCalls = parsed.toolCalls;
        pendingTurn.citations = parsed.citations;
        turns.push(pendingTurn);
        pendingTurn = null;
      } else {
        if (pendingTurn) {
          turns.push(pendingTurn);
          pendingTurn = null;
        }
        turns.push({
          id: msgId,
          userText: '',
          modelText: parsed.modelText,
          thinkingText: parsed.thinkingText,
          thinkingIsSummary: parsed.thinkingIsSummary,
          timestamp: ts,
          userAttachments: [],
          modelImages: parsed.modelImages,
          artifacts: parsed.artifacts,
          toolCalls: parsed.toolCalls,
          citations: parsed.citations,
        });
      }
    }
  }

  if (pendingTurn) {
    turns.push(pendingTurn);
  }

  return turns;
}

export function computeChatStats(chat: ChatRecord): ChatRecord {
  let wordCount = 0;
  let charCount = chat.title.length;
  let hasCodeBlocks = false;
  let hasAttachments = false;
  let hasArtifacts = false;
  let hasThinking = false;
  let hasToolCalls = false;
  const searchChunks: string[] = [];

  for (const turn of chat.turns) {
    const parts: string[] = [];
    if (turn.userText) parts.push(turn.userText);
    if (turn.modelText) parts.push(turn.modelText);

    for (const art of turn.artifacts) {
      hasArtifacts = true;
      if (art.language || art.type === 'widget' || art.content.includes('\n')) {
        hasCodeBlocks = true;
      }
      if (art.title) parts.push(art.title);
      if (art.content) parts.push(art.content);
    }

    for (const att of turn.userAttachments) {
      hasAttachments = true;
      if (att.kind === 'pasted_text') {
        if (att.title) parts.push(att.title);
        if (att.extractedContent) parts.push(att.extractedContent);
      }
    }

    if (turn.modelImages.length > 0) {
      hasAttachments = true;
    }

    if (turn.thinkingText) {
      hasThinking = true;
    }

    if (turn.toolCalls.length > 0) {
      hasToolCalls = true;
    }

    const combined = parts.join('\n');
    if (combined) {
      charCount += combined.length;
      const words = combined.trim().split(/\s+/).filter(Boolean);
      wordCount += words.length;
      if (!hasCodeBlocks && /(^|\n)```/.test(combined)) {
        hasCodeBlocks = true;
      }
      searchChunks.push(combined);
    }
  }

  let createdAt = chat.createdAt;
  const firstTs = chat.turns.find((t) => typeof t.timestamp === 'number')?.timestamp;
  if (firstTs && (!createdAt || firstTs < createdAt)) {
    createdAt = firstTs;
  }

  return {
    ...chat,
    createdAt,
    turnCount: chat.turns.length,
    wordCount,
    charCount,
    hasCodeBlocks,
    hasAttachments,
    hasArtifacts,
    hasThinking,
    hasToolCalls,
    searchBodyLower: searchChunks.join('\n').toLowerCase(),
  };
}
