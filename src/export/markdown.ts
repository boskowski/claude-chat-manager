import type { ChatRecord, ExportOptions } from '../types/chat';

export interface AssetResolutionMap {
  byUrl: Map<string, string>;
}

function yamlEscape(value: string): string {
  return JSON.stringify(value);
}

export function formatChatToMarkdown(
  chat: ChatRecord,
  options: ExportOptions,
  assets?: AssetResolutionMap,
): string {
  const lines: string[] = [];

  lines.push('---');
  lines.push(`title: ${yamlEscape(chat.title)}`);
  lines.push(`id: ${yamlEscape(chat.id)}`);
  lines.push(`url: ${yamlEscape(chat.url)}`);
  lines.push(`updated_at: ${yamlEscape(new Date(chat.updatedAt).toISOString())}`);
  if (chat.createdAt) {
    lines.push(`created_at: ${yamlEscape(new Date(chat.createdAt).toISOString())}`);
  }
  lines.push(`starred: ${chat.starred ? 'true' : 'false'}`);
  if (chat.model) {
    lines.push(`model: ${yamlEscape(chat.model)}`);
  }
  if (chat.project) {
    lines.push(`project: ${yamlEscape(chat.project.name ?? chat.project.id)}`);
  }
  lines.push(`turns: ${chat.turns.length}`);
  lines.push(`exported_at: ${yamlEscape(new Date().toISOString())}`);
  lines.push('---');
  lines.push('');
  lines.push(`# ${chat.title}`);
  lines.push('');

  if (chat.turns.length === 0) {
    lines.push('_No messages captured for this chat._');
    return lines.join('\n');
  }

  chat.turns.forEach((turn, idx) => {
    const tsLabel = turn.timestamp
      ? ` — ${new Date(turn.timestamp).toLocaleString()}`
      : '';

    if (turn.userText || turn.userAttachments.length > 0) {
      lines.push(`## You${tsLabel}`);
      lines.push('');
      if (turn.userText) {
        lines.push(turn.userText.trim());
        lines.push('');
      }
      for (const att of turn.userAttachments) {
        if (att.kind === 'pasted_text') {
          lines.push('<details>');
          lines.push(`<summary>Attachment: ${att.title || 'Pasted text'}</summary>`);
          lines.push('');
          if (att.extractedContent) {
            lines.push('```');
            lines.push(att.extractedContent.trimEnd());
            lines.push('```');
            lines.push('');
          }
          lines.push('</details>');
          lines.push('');
        } else if (att.kind === 'image' && att.url) {
          const target = assets?.byUrl.get(att.url) ?? att.url;
          lines.push(`![${att.title || 'Attachment'}](${target})`);
          lines.push('');
        } else {
          const label = att.title || 'File attachment';
          lines.push(att.url ? `- [${label}](${att.url})` : `- ${label}`);
          lines.push('');
        }
      }
    }

    lines.push('## Claude');
    lines.push('');

    if (options.includeThinking && turn.thinkingText) {
      lines.push('<details>');
      lines.push(
        `<summary>${turn.thinkingIsSummary ? 'Thinking summary' : 'Thinking process'}</summary>`,
      );
      lines.push('');
      lines.push(turn.thinkingText.trim());
      lines.push('');
      lines.push('</details>');
      lines.push('');
    }

    if (turn.modelText) {
      lines.push(turn.modelText.trim());
      lines.push('');
    }

    if (turn.artifacts.length > 0) {
      for (const art of turn.artifacts) {
        lines.push(`### Artifact: ${art.title}`);
        lines.push('');
        if (art.url) {
          lines.push(`Link: ${art.url}`);
          lines.push('');
        }
        if (art.content) {
          const fenceLang = art.language ?? '';
          lines.push(`\`\`\`${fenceLang}`);
          lines.push(art.content.trimEnd());
          lines.push('```');
          lines.push('');
        }
      }
    }

    if (options.includeToolCalls && turn.toolCalls.length > 0) {
      lines.push('<details>');
      lines.push(
        `<summary>Tool calls (${turn.toolCalls.length})</summary>`,
      );
      lines.push('');
      for (const tc of turn.toolCalls) {
        const suffix = tc.summary ? ` — ${tc.summary}` : '';
        lines.push(`- **${tc.name}**${suffix}`);
        if (tc.outputPreview) {
          lines.push(`  > ${tc.outputPreview.replace(/\n+/g, ' ')}`);
        }
      }
      lines.push('');
      lines.push('</details>');
      lines.push('');
    }

    if (turn.modelImages.length > 0) {
      for (const img of turn.modelImages) {
        if (!img.url) continue;
        const target = assets?.byUrl.get(img.url) ?? img.url;
        lines.push(`![${img.title || 'Image'}](${target})`);
      }
      lines.push('');
    }

    if (turn.citations.length > 0) {
      lines.push('**Sources:**');
      for (const cite of turn.citations) {
        const label = cite.title || cite.domain || cite.url;
        lines.push(`- [${label}](${cite.url})`);
      }
      lines.push('');
    }

    if (idx < chat.turns.length - 1) {
      lines.push('---');
      lines.push('');
    }
  });

  return lines.join('\n').trimEnd() + '\n';
}
