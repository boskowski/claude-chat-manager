import type { ChatRecord, ExportOptions } from '../types/chat';
import type { AssetResolutionMap } from './markdown';

export function formatChatToJson(
  chat: ChatRecord,
  options: ExportOptions,
  assets?: AssetResolutionMap,
): string {
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    chat: {
      id: chat.id,
      orgId: chat.orgId,
      url: chat.url,
      title: chat.title,
      starred: chat.starred,
      model: chat.model ?? null,
      modelLabel: chat.modelLabel ?? null,
      platform: chat.platform ?? null,
      project: chat.project ?? null,
      createdAt: chat.createdAt ? new Date(chat.createdAt).toISOString() : null,
      updatedAt: new Date(chat.updatedAt).toISOString(),
      turnCount: chat.turns.length,
      wordCount: chat.wordCount,
      turns: chat.turns.map((turn, index) => ({
        index: index + 1,
        id: turn.id,
        timestamp: turn.timestamp ? new Date(turn.timestamp).toISOString() : null,
        user: {
          text: turn.userText,
          attachments: turn.userAttachments.map((att) => ({
            ...att,
            localPath: att.url ? (assets?.byUrl.get(att.url) ?? undefined) : undefined,
          })),
        },
        assistant: {
          text: turn.modelText,
          ...(options.includeThinking && turn.thinkingText
            ? {
                thinking: turn.thinkingText,
                thinkingIsSummary: turn.thinkingIsSummary ?? false,
              }
            : {}),
          artifacts: turn.artifacts,
          ...(options.includeToolCalls && turn.toolCalls.length > 0
            ? { toolCalls: turn.toolCalls }
            : {}),
          images: turn.modelImages.map((img) => ({
            ...img,
            localPath: img.url ? (assets?.byUrl.get(img.url) ?? undefined) : undefined,
          })),
          citations: turn.citations,
        },
      })),
    },
  };

  return JSON.stringify(payload, null, 2) + '\n';
}
