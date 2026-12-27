import { describe, expect, it, vi } from 'vitest';
import { createDemoChats } from '../utils/demoData';
import { exportChatsToFolder } from './exporter';
import { createUniqueFilenameGenerator } from './filename';
import { buildRichChatHtmlFragment, formatChatToStandaloneHtml } from './html';
import { formatChatToJson } from './json';
import { formatChatToMarkdown } from './markdown';

describe('Export formatters and folder gesture ordering', () => {
  const chats = createDemoChats();

  it('formats Markdown with Claude YAML frontmatter, Artifacts, pasted attachments, and optional tool calls', () => {
    const chatWithWidgetAndTools = chats[3];
    const mdDefault = formatChatToMarkdown(chatWithWidgetAndTools, {
      format: 'markdown',
      includeThinking: true,
      includeToolCalls: false,
      downloadImages: false,
    });

    expect(mdDefault).toContain('model: "claude-sonnet-4-6"');
    expect(mdDefault).toContain('project: "Backend Systems"');
    expect(mdDefault).toContain('starred: false');
    expect(mdDefault).toContain('### Artifact: archive_two_stage_pipeline');
    expect(mdDefault).toContain('Attachment: worker-timeout.log');
    expect(mdDefault).not.toContain('Tool calls (1)');

    const mdWithTools = formatChatToMarkdown(chatWithWidgetAndTools, {
      format: 'markdown',
      includeThinking: true,
      includeToolCalls: true,
      downloadImages: false,
    });
    expect(mdWithTools).toContain('Tool calls (1)');
    expect(mdWithTools).toContain('**web_search**');
  });

  it('formats JSON with Claude metadata, artifacts, and conditional thinking/toolCalls', () => {
    const rawJson = formatChatToJson(chats[0], {
      format: 'json',
      includeThinking: true,
      includeToolCalls: false,
      downloadImages: false,
    });
    const parsed = JSON.parse(rawJson);
    expect(parsed.chat.model).toBe('claude-opus-5-6');
    expect(parsed.chat.starred).toBe(true);
    expect(parsed.chat.project.name).toBe('Backend Systems');
    expect(parsed.chat.turns[0].assistant.artifacts).toHaveLength(1);
    expect(parsed.chat.turns[0].assistant.thinking).toContain('Promise-based');
  });

  it('builds Gmail-ready HTML excluding non-Artifact tool calls while preserving Artifacts', async () => {
    const emailHtml = await buildRichChatHtmlFragment(chats[3], {
      includeThinking: false,
      includeToolCalls: true,
      forEmailClipboard: true,
    });
    expect(emailHtml).toContain('Artifact: archive_two_stage_pipeline');
    expect(emailHtml).not.toContain('Tool calls');

    const standalone = await formatChatToStandaloneHtml(chats[3], {
      format: 'html',
      includeThinking: true,
      includeToolCalls: true,
      downloadImages: false,
    });
    expect(standalone).toContain('Claude Chat Export');
    expect(standalone).toContain('Tool calls (1)');
  });

  it('deduplicates colliding export filenames', () => {
    const next = createUniqueFilenameGenerator();
    const ts = Date.parse('2026-12-27T12:00:00Z');
    expect(next('Same Title', ts, 'md')).toBe('2026-12-27_same-title.md');
    expect(next('Same Title', ts, 'md')).toBe('2026-12-27_same-title-2.md');
  });

  it('invokes showDirectoryPicker before awaiting ensureHydrated', async () => {
    const callOrder: string[] = [];
    const writeSpy = vi.fn().mockResolvedValue(undefined);
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    const fakeDirHandle = {
      name: 'claude-export',
      getFileHandle: vi.fn().mockResolvedValue({
        createWritable: vi.fn().mockResolvedValue({ write: writeSpy, close: closeSpy }),
      }),
      getDirectoryHandle: vi.fn(),
    };

    (window as unknown as Record<string, unknown>).showDirectoryPicker = vi.fn().mockImplementation(async () => {
      callOrder.push('picker');
      return fakeDirHandle;
    });

    const unindexed = { ...chats[1], indexStatus: 'metadata_only' as const };
    await exportChatsToFolder(
      [unindexed],
      { format: 'markdown', includeThinking: false, includeToolCalls: false, downloadImages: false },
      {
        ensureHydrated: async (c) => {
          callOrder.push('hydrate');
          return { ...c, indexStatus: 'indexed' };
        },
      },
    );

    expect(callOrder).toEqual(['picker', 'hydrate']);
    delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
  });
});
