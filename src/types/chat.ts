export interface ClaudeOrganization {
  id: string;
  name: string;
  capabilities: string[];
}

export interface ChatAttachment {
  url?: string;
  title?: string;
  mimeType?: string;
  kind: 'image' | 'file' | 'pasted_text';
  fileUuid?: string;
  sizeBytes?: number;
  extractedContent?: string;
}

export interface ChatArtifact {
  id?: string;
  title: string;
  type?: string;
  language?: string;
  content: string;
  url?: string;
  sourceTool: string;
}

export interface ChatToolCall {
  id?: string;
  name: string;
  summary?: string;
  inputPreview?: string;
  outputPreview?: string;
  isError?: boolean;
}

export interface ChatCitation {
  url: string;
  title?: string;
  domain?: string;
}

export interface ChatTurn {
  id: string;
  userText: string;
  modelText: string;
  thinkingText?: string;
  thinkingIsSummary?: boolean;
  timestamp?: number; // epoch ms
  userAttachments: ChatAttachment[];
  modelImages: ChatAttachment[];
  artifacts: ChatArtifact[];
  toolCalls: ChatToolCall[];
  citations: ChatCitation[];
}

export interface ChatProjectInfo {
  id: string;
  name?: string;
}

export type IndexStatus = 'metadata_only' | 'indexed' | 'error';

export interface ChatRecord {
  id: string; // Claude conversation UUID
  orgId: string; // Claude organization UUID
  url: string; // https://claude.ai/chat/<uuid>
  title: string;
  starred: boolean;
  archived?: boolean;
  model?: string; // raw slug, e.g. "claude-opus-5-6"
  modelLabel?: string; // formatted display label, e.g. "Opus 5.6"
  platform?: string; // e.g. "CLAUDE_AI", "VOICE"
  project?: ChatProjectInfo;
  createdAt?: number; // epoch ms
  updatedAt: number; // epoch ms
  listOrder: number; // 0 = most recent

  // Stage-2 indexed fields
  indexStatus: IndexStatus;
  indexedAt?: number;
  indexError?: string;
  turns: ChatTurn[];

  // Precomputed facets & stats for instant filtering/sorting
  turnCount: number;
  wordCount: number;
  charCount: number;
  hasCodeBlocks: boolean;
  hasAttachments: boolean;
  hasArtifacts: boolean;
  hasThinking: boolean;
  hasToolCalls: boolean;
  searchBodyLower: string; // concatenated user + model + artifact + pasted attachment text
}

export type DatePreset = 'all' | '7d' | '30d' | '90d' | '365d' | 'custom';
export type StarredFilter = 'all' | 'starred' | 'unstarred';
export type LengthFilter = 'all' | 'single' | 'short' | 'medium' | 'long';
export type SortField = 'updatedAt' | 'title' | 'turnCount' | 'wordCount';
export type SortDirection = 'desc' | 'asc';

export interface FilterState {
  query: string;
  titleOnly: boolean;
  regexMode: boolean;
  datePreset: DatePreset;
  dateFrom: string; // YYYY-MM-DD or ''
  dateTo: string; // YYYY-MM-DD or ''
  starred: StarredFilter;
  length: LengthFilter;
  hasCode: boolean;
  hasAttachments: boolean;
  hasArtifacts: boolean;
  usesProject: boolean;
  projectId: string; // '' for any project
  model: string; // '' for any model
  selectedOnly: boolean;
  sortField: SortField;
  sortDirection: SortDirection;
}

export const DEFAULT_FILTER_STATE: FilterState = {
  query: '',
  titleOnly: false,
  regexMode: false,
  datePreset: 'all',
  dateFrom: '',
  dateTo: '',
  starred: 'all',
  length: 'all',
  hasCode: false,
  hasAttachments: false,
  hasArtifacts: false,
  usesProject: false,
  projectId: '',
  model: '',
  selectedOnly: false,
  sortField: 'updatedAt',
  sortDirection: 'desc',
};

export type ExportFormat = 'markdown' | 'json' | 'html';

export interface ExportOptions {
  format: ExportFormat;
  includeThinking: boolean;
  includeToolCalls: boolean;
  downloadImages: boolean;
}

export type SyncPhase =
  | 'idle'
  | 'authenticating'
  | 'listing'
  | 'indexing'
  | 'paused'
  | 'signed_out'
  | 'error';

export interface SyncStatus {
  phase: SyncPhase;
  totalChats: number;
  indexedChats: number;
  failedChats: number;
  lastListSyncAt?: number;
  listTruncated?: boolean;
  message?: string;
  warning?: string;
  error?: string;
}

export interface BatchProgress {
  total: number;
  completed: number;
  succeeded: number;
  failed: Array<{ id: string; title: string; error: string }>;
  cancelled: boolean;
}
