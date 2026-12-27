import { computeChatStats } from '../claude/parser';
import type { ChatRecord } from '../types/chat';

export function isDemoMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('demo') === '1';
}

export function createDemoChats(): ChatRecord[] {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const orgId = 'demo-org-0001';

  const raw: ChatRecord[] = [
    {
      id: 'c1a00001-0000-4000-8000-000000000001',
      orgId,
      url: 'https://claude.ai/chat/c1a00001-0000-4000-8000-000000000001',
      title: 'TypeScript IndexedDB migration pattern',
      starred: true,
      model: 'claude-opus-5-6',
      modelLabel: 'Opus 5.6',
      platform: 'CLAUDE_AI',
      project: { id: 'proj-eng', name: 'Backend Systems' },
      createdAt: now - 2 * DAY,
      updatedAt: now - 2 * 3600 * 1000,
      listOrder: 0,
      indexStatus: 'indexed',
      indexedAt: now - 60_000,
      turns: [
        {
          id: 't_1',
          timestamp: now - 2 * DAY,
          userText: 'Show a clean TypeScript helper to open IndexedDB with schema versioning.',
          modelText:
            'Here is a minimal typed wrapper around `indexedDB.open` with idempotent schema upgrades:\n\n```ts\nexport function openDb(name: string, version: number): Promise<IDBDatabase> {\n  return new Promise((resolve, reject) => {\n    const req = indexedDB.open(name, version);\n    req.onupgradeneeded = () => {\n      const db = req.result;\n      if (!db.objectStoreNames.contains("chats")) {\n        db.createObjectStore("chats", { keyPath: "id" });\n      }\n    };\n    req.onsuccess = () => resolve(req.result);\n    req.onerror = () => reject(req.error);\n  });\n}\n```',
          thinkingText:
            'The user needs a compact Promise-based TypeScript wrapper for IndexedDB with safe schema upgrades and an artifact helper.',
          thinkingIsSummary: false,
          userAttachments: [],
          modelImages: [],
          artifacts: [
            {
              id: 'idb-helper',
              title: 'IndexedDB Store Helper',
              type: 'application/vnd.ant.code',
              language: 'typescript',
              content:
                'export async function putBatch<T>(db: IDBDatabase, store: string, items: T[]): Promise<void> {\n  const tx = db.transaction(store, "readwrite");\n  const os = tx.objectStore(store);\n  for (const item of items) os.put(item);\n  await new Promise<void>((res, rej) => {\n    tx.oncomplete = () => res();\n    tx.onerror = () => rej(tx.error);\n  });\n}',
              sourceTool: 'artifacts',
            },
          ],
          toolCalls: [],
          citations: [
            {
              url: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
              title: 'IndexedDB API — MDN Web Docs',
              domain: 'developer.mozilla.org',
            },
          ],
        },
        {
          id: 't_2',
          timestamp: now - 2 * 3600 * 1000,
          userText: 'How should I batch writes cleanly inside one transaction?',
          modelText:
            'Enqueue every `.put()` synchronously inside a single `readwrite` transaction and await `tx.oncomplete`. Avoid awaiting unrelated promises inside the loop because idle transactions auto-commit.',
          userAttachments: [],
          modelImages: [],
          artifacts: [],
          toolCalls: [],
          citations: [],
        },
      ],
      turnCount: 0,
      wordCount: 0,
      charCount: 0,
      hasCodeBlocks: false,
      hasAttachments: false,
      hasArtifacts: false,
      hasThinking: false,
      hasToolCalls: false,
      searchBodyLower: '',
    },
    {
      id: 'c1a00002-0000-4000-8000-000000000002',
      orgId,
      url: 'https://claude.ai/chat/c1a00002-0000-4000-8000-000000000002',
      title: 'Quick unit conversion: 185C to Fahrenheit',
      starred: false,
      model: 'claude-sonnet-5-5',
      modelLabel: 'Sonnet 5.5',
      platform: 'CLAUDE_AI',
      createdAt: now - 5 * DAY,
      updatedAt: now - 5 * DAY,
      listOrder: 1,
      indexStatus: 'indexed',
      indexedAt: now - 60_000,
      turns: [
        {
          id: 't_3',
          timestamp: now - 5 * DAY,
          userText: '185 C in F?',
          modelText: '185 °C is **365 °F**.',
          userAttachments: [],
          modelImages: [],
          artifacts: [],
          toolCalls: [],
          citations: [],
        },
      ],
      turnCount: 0,
      wordCount: 0,
      charCount: 0,
      hasCodeBlocks: false,
      hasAttachments: false,
      hasArtifacts: false,
      hasThinking: false,
      hasToolCalls: false,
      searchBodyLower: '',
    },
    {
      id: 'c1a00003-0000-4000-8000-000000000003',
      orgId,
      url: 'https://claude.ai/chat/c1a00003-0000-4000-8000-000000000003',
      title: 'Quarterly architecture review email draft',
      starred: true,
      model: 'claude-opus-5-5',
      modelLabel: 'Opus 5.5',
      platform: 'CLAUDE_AI',
      project: { id: 'proj-writing', name: 'Writing & Strategy' },
      createdAt: now - 14 * DAY,
      updatedAt: now - 12 * DAY,
      listOrder: 2,
      indexStatus: 'indexed',
      indexedAt: now - 60_000,
      turns: [
        {
          id: 't_4',
          timestamp: now - 14 * DAY,
          userText:
            'Draft a concise summary table of latency milestones for Q4 with three columns: Service, P95 Before, P95 After.',
          modelText:
            'Here is a clean summary table ready to paste into Gmail:\n\n| Service | P95 Before | P95 After |\n| --- | --- | --- |\n| Auth Gateway | 142 ms | 68 ms |\n| Search Index | 310 ms | 115 ms |\n| Export Worker | 890 ms | 410 ms |\n\n- **Total reduction:** ~54% median latency improvement across all critical paths.\n- **Next step:** Enable adaptive caching in EU-West.',
          thinkingText:
            '- Structured latency metrics into a concise 3-column Markdown table.\n- Added two executive bullet takeaways for email readability.',
          thinkingIsSummary: true,
          userAttachments: [],
          modelImages: [],
          artifacts: [],
          toolCalls: [],
          citations: [],
        },
      ],
      turnCount: 0,
      wordCount: 0,
      charCount: 0,
      hasCodeBlocks: false,
      hasAttachments: false,
      hasArtifacts: false,
      hasThinking: false,
      hasToolCalls: false,
      searchBodyLower: '',
    },
    {
      id: 'c1a00004-0000-4000-8000-000000000004',
      orgId,
      url: 'https://claude.ai/chat/c1a00004-0000-4000-8000-000000000004',
      title: 'Archive pipeline diagram and server log triage',
      starred: false,
      model: 'claude-sonnet-4-6',
      modelLabel: 'Sonnet 4.6',
      platform: 'CLAUDE_AI',
      project: { id: 'proj-eng', name: 'Backend Systems' },
      createdAt: now - 42 * DAY,
      updatedAt: now - 40 * DAY,
      listOrder: 3,
      indexStatus: 'indexed',
      indexedAt: now - 60_000,
      turns: [
        {
          id: 't_5',
          timestamp: now - 42 * DAY,
          userText: 'Review this pasted worker log and sketch the two-stage archive flow.',
          modelText:
            'The dead-letter consumer stalls when batch commits exceed 10 seconds. Splitting ingestion and archival into two stages eliminates lock contention.',
          userAttachments: [
            {
              title: 'worker-timeout.log',
              mimeType: 'txt',
              kind: 'pasted_text',
              sizeBytes: 184,
              extractedContent:
                '2026-11-15T10:12:04Z WARN archive-worker batch=4096 duration_ms=11420 err=lock_wait_timeout\n2026-11-15T10:12:15Z ERROR dlq-consumer retry_exhausted job_id=99281',
            },
          ],
          modelImages: [],
          artifacts: [
            {
              id: 'widget-1',
              title: 'archive_two_stage_pipeline',
              type: 'widget',
              language: 'svg',
              content:
                '<svg viewBox="0 0 420 120" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="30" width="160" height="60" rx="8"/><text x="90" y="65" text-anchor="middle">Stage 1: Ingest</text><rect x="240" y="30" width="160" height="60" rx="8"/><text x="320" y="65" text-anchor="middle">Stage 2: Archive</text></svg>',
              sourceTool: 'visualize:show_widget',
            },
          ],
          toolCalls: [
            {
              id: 'tu_1',
              name: 'web_search',
              summary: 'PostgreSQL lock_wait_timeout batch archive queue',
              inputPreview: '{"query":"PostgreSQL lock_wait_timeout batch archive queue"}',
              outputPreview: 'Found 4 relevant PostgreSQL MVCC tuning references.',
            },
          ],
          citations: [],
        },
      ],
      turnCount: 0,
      wordCount: 0,
      charCount: 0,
      hasCodeBlocks: false,
      hasAttachments: false,
      hasArtifacts: false,
      hasThinking: false,
      hasToolCalls: false,
      searchBodyLower: '',
    },
    {
      id: 'c1a00005-0000-4000-8000-000000000005',
      orgId,
      url: 'https://claude.ai/chat/c1a00005-0000-4000-8000-000000000005',
      title: 'Linux Wayland clipboard debugging notes',
      starred: false,
      model: 'claude-opus-5-6',
      modelLabel: 'Opus 5.6',
      platform: 'CLAUDE_AI',
      createdAt: now - 120 * DAY,
      updatedAt: now - 118 * DAY,
      listOrder: 4,
      indexStatus: 'indexed',
      indexedAt: now - 60_000,
      turns: Array.from({ length: 6 }, (_, i) => ({
        id: `t_wl_${i}`,
        timestamp: now - (120 - i * 0.2) * DAY,
        userText: `Step ${i + 1}: Check wl-paste MIME targets for text/html on Wayland.`,
        modelText: `Run \`wl-paste --list-types\` to confirm both \`text/html\` and \`text/plain\` MIME entries are advertised cleanly.\n\n\`\`\`bash\nwl-paste --type text/html | head -c 200\n\`\`\``,
        userAttachments: [],
        modelImages: [],
        artifacts: [],
        toolCalls: [],
        citations: [],
      })),
      turnCount: 0,
      wordCount: 0,
      charCount: 0,
      hasCodeBlocks: false,
      hasAttachments: false,
      hasArtifacts: false,
      hasThinking: false,
      hasToolCalls: false,
      searchBodyLower: '',
    },
  ];

  return raw.map(computeChatStats);
}
