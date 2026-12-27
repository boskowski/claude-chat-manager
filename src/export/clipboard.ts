import type { ChatRecord } from '../types/chat';
import { buildRichChatHtmlFragment } from './html';

function buildPlainTextTranscript(chat: ChatRecord, includeThinking: boolean): string {
  const lines: string[] = [
    chat.title,
    `URL: ${chat.url}`,
    `Updated: ${new Date(chat.updatedAt).toLocaleString()}`,
    ...(chat.modelLabel ? [`Model: ${chat.modelLabel}`] : []),
    ...(chat.project ? [`Project: ${chat.project.name ?? chat.project.id}`] : []),
    '',
  ];

  for (const turn of chat.turns) {
    if (turn.userText) {
      lines.push('YOU:');
      lines.push(turn.userText.trim());
      lines.push('');
    }
    lines.push('CLAUDE:');
    if (includeThinking && turn.thinkingText) {
      lines.push(turn.thinkingIsSummary ? '[Thinking summary]' : '[Thinking process]');
      lines.push(turn.thinkingText.trim());
      lines.push('');
    }
    if (turn.modelText) {
      lines.push(turn.modelText.trim());
    }
    for (const art of turn.artifacts) {
      lines.push('');
      lines.push(`[Artifact: ${art.title}]`);
      if (art.url) lines.push(art.url);
      if (art.content) lines.push(art.content.trim());
    }
    if (turn.citations.length > 0) {
      lines.push('');
      lines.push('Sources:');
      for (const c of turn.citations) {
        lines.push(`- ${c.title || c.domain || c.url}: ${c.url}`);
      }
    }
    lines.push('');
    lines.push('----------------------------------------');
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

/**
 * Copies a single chat as rich inline-styled HTML (text/html) with a text/plain fallback,
 * ready to paste directly into Gmail. Excludes thinking and non-Artifact tool calls by default.
 */
export async function copyChatAsRichHtml(
  chat: ChatRecord,
  options?: { includeThinking?: boolean },
): Promise<void> {
  const includeThinking = options?.includeThinking ?? false;
  const html = await buildRichChatHtmlFragment(chat, {
    includeThinking,
    includeToolCalls: false,
    forEmailClipboard: true,
  });
  const plain = buildPlainTextTranscript(chat, includeThinking);

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const item = new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([plain], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([item]);
    return;
  }

  await navigator.clipboard.writeText(plain);
}
