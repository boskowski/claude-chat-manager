import { describe, expect, it } from 'vitest';
import {
  computeChatStats,
  formatModelLabel,
  parseConversationItem,
  parseConversationTurns,
  parseOrganizations,
  selectActiveBranch,
  type RawClaudeConversationDetail,
  type RawClaudeMessage,
} from './parser';
import type { ChatRecord } from '../types/chat';

describe('Claude parser', () => {
  it('filters organizations to chat-capable orgs only', () => {
    const raw = [
      { uuid: 'org-chat-1', name: 'Personal', capabilities: ['claude_pro', 'chat'] },
      { uuid: 'org-api-only', name: 'API Org', capabilities: ['api'] },
      { uuid: 'org-chat-2', name: 'Team Workspace', capabilities: ['chat', 'team'] },
    ];
    const parsed = parseOrganizations(raw);
    expect(parsed.map((o) => o.id)).toEqual(['org-chat-1', 'org-chat-2']);
  });

  it('formats modern and legacy Claude model slugs cleanly', () => {
    expect(formatModelLabel('claude-opus-5-6')).toBe('Opus 5.6');
    expect(formatModelLabel('claude-sonnet-4-6')).toBe('Sonnet 4.6');
    expect(formatModelLabel('claude-fable-5')).toBe('Fable 5');
    expect(formatModelLabel('claude-3-5-sonnet-20241022')).toBe('Sonnet 3.5');
    expect(formatModelLabel('claude-3-opus-20240229')).toBe('Opus 3');
    expect(formatModelLabel('claude-haiku-4-5-20251001')).toBe('Haiku 4.5');
    expect(formatModelLabel(undefined)).toBeUndefined();
  });

  it('follows only the active branch from current_leaf_message_uuid back to root', () => {
    const root = '00000000-0000-4000-8000-000000000000';
    const messages: RawClaudeMessage[] = [
      { uuid: 'm1', sender: 'human', index: 0, parent_message_uuid: root, text: 'First prompt' },
      { uuid: 'm2a', sender: 'assistant', index: 1, parent_message_uuid: 'm1', text: 'Old response' },
      { uuid: 'm2b', sender: 'assistant', index: 2, parent_message_uuid: 'm1', text: 'Regenerated response' },
      { uuid: 'm3', sender: 'human', index: 3, parent_message_uuid: 'm2b', text: 'Follow up' },
      { uuid: 'm4', sender: 'assistant', index: 4, parent_message_uuid: 'm3', text: 'Final answer' },
    ];

    const branch = selectActiveBranch(messages, 'm4');
    expect(branch.map((m) => m.uuid)).toEqual(['m1', 'm2b', 'm3', 'm4']);
  });

  it('parses thinking raw + summaries, Artifacts, widgets, tool calls, attachments, files, and citations', () => {
    const orgId = 'org-1';
    const detail: RawClaudeConversationDetail = {
      uuid: 'conv-1',
      name: 'Full Feature Chat',
      model: 'claude-opus-5-6',
      is_starred: true,
      project: { uuid: 'proj-1', name: 'KI-Tutor' },
      created_at: '2026-12-20T10:00:00Z',
      updated_at: '2026-12-20T10:05:00Z',
      current_leaf_message_uuid: 'm4',
      chat_messages: [
        {
          uuid: 'm1',
          sender: 'human',
          parent_message_uuid: '00000000-0000-4000-8000-000000000000',
          created_at: '2026-12-20T10:00:00Z',
          content: [{ type: 'text', text: 'Analyze this log and build a helper.' }],
          attachments: [
            {
              file_name: 'error.log',
              file_type: 'txt',
              file_size: 42,
              extracted_content: 'CRITICAL_TOKEN_9988 timeout detected',
            },
          ],
          files: [
            {
              file_uuid: 'img-1',
              file_name: 'diagram.png',
              file_kind: 'image',
              media_type: 'image/png',
              preview_url: '/api/org-1/files/img-1/preview',
            },
          ],
        },
        {
          uuid: 'm2',
          sender: 'assistant',
          parent_message_uuid: 'm1',
          created_at: '2026-12-20T10:01:00Z',
          content: [
            {
              type: 'thinking',
              thinking: '',
              summaries: [
                { summary: 'Checked error log.' },
                { summary: 'Created TypeScript helper artifact.' },
              ],
            },
            {
              type: 'tool_use',
              id: 'tu-search',
              name: 'web_search',
              input: { query: 'timeout retry backoff' },
            },
            {
              type: 'tool_result',
              tool_use_id: 'tu-search',
              name: 'web_search',
              content: [{ type: 'text', text: 'Exponential backoff docs' }],
            },
            {
              type: 'tool_use',
              id: 'tu-art',
              name: 'artifacts',
              input: {
                command: 'create',
                id: 'retry-util',
                title: 'Retry Utility',
                type: 'application/vnd.ant.code',
                language: 'typescript',
                content: 'export const RETRY_LIMIT = 3;',
              },
            },
            {
              type: 'text',
              text: 'Use exponential backoff for retries.',
              citations: [
                {
                  url: 'https://example.com/backoff',
                  title: 'Backoff Guide',
                  metadata: { site_domain: 'example.com' },
                },
              ],
            },
          ],
        },
        {
          uuid: 'm3',
          sender: 'human',
          parent_message_uuid: 'm2',
          created_at: '2026-12-20T10:03:00Z',
          content: [{ type: 'text', text: 'Update limit to 5 and draw a widget.' }],
        },
        {
          uuid: 'm4',
          sender: 'assistant',
          parent_message_uuid: 'm3',
          created_at: '2026-12-20T10:04:00Z',
          content: [
            {
              type: 'thinking',
              thinking: 'I will patch RETRY_LIMIT from 3 to 5 and emit an SVG widget.',
            },
            {
              type: 'tool_use',
              id: 'tu-art-upd',
              name: 'artifacts',
              input: {
                command: 'update',
                id: 'retry-util',
                old_str: 'RETRY_LIMIT = 3',
                new_str: 'RETRY_LIMIT = 5',
              },
            },
            {
              type: 'tool_use',
              id: 'tu-widget',
              name: 'visualize:show_widget',
              input: {
                title: 'Pipeline Diagram',
                widget_code: '<svg><rect /></svg>',
              },
            },
            {
              type: 'text',
              text: 'Updated and rendered the diagram.',
            },
          ],
        },
      ],
    };

    const meta = parseConversationItem(detail, orgId)!;
    expect(meta.starred).toBe(true);
    expect(meta.project).toEqual({ id: 'proj-1', name: 'KI-Tutor' });
    expect(meta.modelLabel).toBe('Opus 5.6');

    const turns = parseConversationTurns(detail, orgId);
    expect(turns).toHaveLength(2);

    // Turn 1: thinking summary, pasted text attachment, image file, artifact, tool call, citation
    expect(turns[0].thinkingIsSummary).toBe(true);
    expect(turns[0].thinkingText).toContain('- Checked error log.');
    expect(turns[0].userAttachments).toHaveLength(2);
    expect(turns[0].userAttachments[0].url).toBe('https://claude.ai/api/org-1/files/img-1/preview');
    expect(turns[0].userAttachments[1].kind).toBe('pasted_text');
    expect(turns[0].userAttachments[1].extractedContent).toContain('CRITICAL_TOKEN_9988');
    expect(turns[0].artifacts).toHaveLength(1);
    expect(turns[0].artifacts[0].title).toBe('Retry Utility');
    expect(turns[0].toolCalls).toHaveLength(1);
    expect(turns[0].toolCalls[0].name).toBe('web_search');
    expect(turns[0].toolCalls[0].outputPreview).toContain('Exponential backoff');
    expect(turns[0].citations).toEqual([
      { url: 'https://example.com/backoff', title: 'Backoff Guide', domain: 'example.com' },
    ]);

    // Turn 2: raw thinking, patched artifact, SVG widget
    expect(turns[1].thinkingIsSummary).toBe(false);
    expect(turns[1].thinkingText).toContain('patch RETRY_LIMIT');
    expect(turns[1].artifacts).toHaveLength(2);
    expect(turns[1].artifacts[0].content).toBe('export const RETRY_LIMIT = 5;');
    expect(turns[1].artifacts[1].language).toBe('svg');

    // Stats & search index include artifacts and pasted text attachments
    const record: ChatRecord = computeChatStats({
      id: meta.id,
      orgId,
      url: meta.url,
      title: meta.title,
      starred: meta.starred,
      model: meta.model,
      modelLabel: meta.modelLabel,
      project: meta.project,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt!,
      listOrder: 0,
      indexStatus: 'indexed',
      turns,
      turnCount: 0,
      wordCount: 0,
      charCount: 0,
      hasCodeBlocks: false,
      hasAttachments: false,
      hasArtifacts: false,
      hasThinking: false,
      hasToolCalls: false,
      searchBodyLower: '',
    });

    expect(record.turnCount).toBe(2);
    expect(record.hasArtifacts).toBe(true);
    expect(record.hasCodeBlocks).toBe(true);
    expect(record.hasAttachments).toBe(true);
    expect(record.hasThinking).toBe(true);
    expect(record.hasToolCalls).toBe(true);
    expect(record.searchBodyLower).toContain('critical_token_9988');
    expect(record.searchBodyLower).toContain('retry_limit = 5');
  });
});
