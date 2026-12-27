import type { ChatRecord, ExportOptions } from '../types/chat';
import {
  escapeHtml,
  renderMarkdownToRawHtml,
  sanitizeHtmlString,
} from '../utils/sanitize';
import type { AssetResolutionMap } from './markdown';

function applyInlineEmailStyles(html: string): string {
  return html
    .replace(/<p>/g, '<p style="margin:0 0 10px 0;line-height:1.55;">')
    .replace(
      /<h1>/g,
      '<h1 style="margin:14px 0 8px 0;font-size:18px;font-weight:700;line-height:1.3;">',
    )
    .replace(
      /<h2>/g,
      '<h2 style="margin:14px 0 8px 0;font-size:16px;font-weight:700;line-height:1.35;">',
    )
    .replace(
      /<h3>/g,
      '<h3 style="margin:12px 0 6px 0;font-size:14.5px;font-weight:600;line-height:1.35;">',
    )
    .replace(/<ul>/g, '<ul style="margin:0 0 10px 0;padding-left:22px;line-height:1.55;">')
    .replace(/<ol>/g, '<ol style="margin:0 0 10px 0;padding-left:22px;line-height:1.55;">')
    .replace(/<li>/g, '<li style="margin:3px 0;">')
    .replace(
      /<blockquote>/g,
      '<blockquote style="margin:10px 0;padding:8px 12px;border-left:3px solid #d6ccc2;background:#faf7f2;color:#44403c;">',
    )
    .replace(
      /<pre>/g,
      '<pre style="margin:10px 0;padding:12px;background:#f5f0ea;border:1px solid #e7ded4;border-radius:6px;overflow-x:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.45;color:#1c1917;">',
    )
    .replace(
      /<code>/g,
      '<code style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:0.9em;background:#f5f0ea;padding:1px 4px;border-radius:3px;">',
    )
    .replace(
      /<code class="([^"]+)">/g,
      '<code class="$1" style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;background:transparent;padding:0;">',
    )
    .replace(
      /<table>/g,
      '<table style="border-collapse:collapse;width:100%;margin:10px 0;font-size:13px;">',
    )
    .replace(
      /<th>/g,
      '<th style="border:1px solid #d6ccc2;padding:6px 10px;background:#f5f0ea;text-align:left;font-weight:600;">',
    )
    .replace(
      /<td>/g,
      '<td style="border:1px solid #d6ccc2;padding:6px 10px;vertical-align:top;">',
    )
    .replace(/<a /g, '<a style="color:#b8502b;text-decoration:underline;" ')
    .replace(/<hr\s*\/?>/g, '<hr style="border:none;border-top:1px solid #e7ded4;margin:14px 0;">');
}

/**
 * Builds Gmail-compatible inline-styled HTML fragment (also used inside standalone HTML export).
 */
export async function buildRichChatHtmlFragment(
  chat: ChatRecord,
  options: {
    includeThinking: boolean;
    includeToolCalls?: boolean;
    forEmailClipboard?: boolean;
  },
  assets?: AssetResolutionMap,
): Promise<string> {
  const parts: string[] = [];
  const updatedStr = new Date(chat.updatedAt).toLocaleString();
  const projectLabel = chat.project
    ? ` · Project: ${escapeHtml(chat.project.name ?? chat.project.id)}`
    : '';
  const modelLabel = chat.modelLabel ? ` · ${escapeHtml(chat.modelLabel)}` : '';

  parts.push(
    `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;font-size:14px;line-height:1.55;max-width:820px;">`,
  );

  parts.push(
    `<div style="border-bottom:2px solid #e7ded4;padding-bottom:12px;margin-bottom:18px;">` +
      `<h1 style="margin:0 0 6px 0;font-size:20px;font-weight:700;color:#1c1917;">${escapeHtml(chat.title)}</h1>` +
      `<div style="font-size:12px;color:#57534e;">` +
      `Updated ${escapeHtml(updatedStr)} · ${chat.turns.length} ${chat.turns.length === 1 ? 'turn' : 'turns'}${modelLabel}${projectLabel} · ` +
      `<a href="${escapeHtml(chat.url)}" style="color:#b8502b;text-decoration:underline;">Open in Claude</a>` +
      `</div></div>`,
  );

  if (chat.turns.length === 0) {
    parts.push(`<p style="color:#78716c;font-style:italic;">No messages captured for this chat.</p>`);
  }

  for (const turn of chat.turns) {
    const tsBadge = turn.timestamp
      ? `<span style="font-weight:400;font-size:11px;color:#78716c;margin-left:8px;">${escapeHtml(new Date(turn.timestamp).toLocaleString())}</span>`
      : '';

    if (turn.userText || turn.userAttachments.length > 0) {
      const userHtml = applyInlineEmailStyles(
        await sanitizeHtmlString(renderMarkdownToRawHtml(turn.userText)),
      );
      parts.push(
        `<div style="margin-bottom:14px;padding:12px 16px;background:#faf7f2;border:1px solid #e7ded4;border-left:4px solid #b8502b;border-radius:8px;">` +
          `<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#9a3e20;margin-bottom:6px;">You${tsBadge}</div>` +
          `<div>${userHtml}</div>`,
      );

      if (turn.userAttachments.length > 0) {
        parts.push(`<div style="margin-top:8px;">`);
        for (const att of turn.userAttachments) {
          if (att.kind === 'pasted_text') {
            const label = escapeHtml(att.title || 'Pasted text');
            if (options.forEmailClipboard) {
              parts.push(
                `<div style="margin:6px 0;padding:8px 10px;background:#f5f0ea;border:1px solid #e7ded4;border-radius:6px;font-size:12px;">` +
                  `<strong>Attachment: ${label}</strong>` +
                  (att.extractedContent
                    ? `<pre style="margin:6px 0 0 0;white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;">${escapeHtml(att.extractedContent)}</pre>`
                    : '') +
                  `</div>`,
              );
            } else {
              parts.push(
                `<details style="margin:6px 0;padding:8px 10px;background:#f5f0ea;border:1px solid #e7ded4;border-radius:6px;font-size:12.5px;">` +
                  `<summary style="cursor:pointer;font-weight:600;">Attachment: ${label}</summary>` +
                  (att.extractedContent
                    ? `<pre style="margin:8px 0 0 0;white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;">${escapeHtml(att.extractedContent)}</pre>`
                    : '') +
                  `</details>`,
              );
            }
          } else if (att.kind === 'image' && att.url) {
            const src = assets?.byUrl.get(att.url) ?? att.url;
            const alt = escapeHtml(att.title || 'Attachment');
            parts.push(
              `<div style="margin:6px 0;"><img src="${escapeHtml(src)}" alt="${alt}" referrerpolicy="no-referrer" style="max-width:100%;height:auto;border-radius:6px;border:1px solid #e7ded4;" /></div>`,
            );
          } else {
            parts.push(
              `<div style="margin:4px 0;font-size:12px;color:#57534e;">File: ${escapeHtml(att.title || 'Attachment')}</div>`,
            );
          }
        }
        parts.push(`</div>`);
      }
      parts.push(`</div>`);
    }

    // Claude assistant turn
    parts.push(
      `<div style="margin-bottom:22px;padding:12px 16px;background:#ffffff;border:1px solid #e7ded4;border-left:4px solid #d97757;border-radius:8px;">` +
        `<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#b8502b;margin-bottom:8px;">Claude</div>`,
    );

    if (options.includeThinking && turn.thinkingText) {
      const thinkTitle = turn.thinkingIsSummary ? 'Thinking summary' : 'Thinking process';
      const thinkHtml = applyInlineEmailStyles(
        await sanitizeHtmlString(renderMarkdownToRawHtml(turn.thinkingText)),
      );
      if (options.forEmailClipboard) {
        parts.push(
          `<div style="margin:0 0 12px 0;padding:10px 12px;background:#faf7f2;border:1px dashed #d6ccc2;border-radius:6px;font-size:12.5px;color:#57534e;">` +
            `<div style="font-weight:600;margin-bottom:4px;color:#44403c;">${thinkTitle}</div>` +
            `${thinkHtml}</div>`,
        );
      } else {
        parts.push(
          `<details style="margin:0 0 12px 0;padding:8px 12px;background:#faf7f2;border:1px solid #e7ded4;border-radius:6px;font-size:13px;color:#57534e;">` +
            `<summary style="cursor:pointer;font-weight:600;color:#44403c;">${thinkTitle}</summary>` +
            `<div style="margin-top:8px;">${thinkHtml}</div></details>`,
        );
      }
    }

    const modelHtml = applyInlineEmailStyles(
      await sanitizeHtmlString(renderMarkdownToRawHtml(turn.modelText)),
    );
    parts.push(`<div>${modelHtml}</div>`);

    if (turn.artifacts.length > 0) {
      for (const art of turn.artifacts) {
        const langBadge = art.language
          ? ` <span style="font-weight:400;font-size:11px;color:#78716c;">(${escapeHtml(art.language)})</span>`
          : '';
        parts.push(
          `<div style="margin:12px 0;padding:10px 12px;background:#faf7f2;border:1px solid #e2d5c8;border-radius:8px;">` +
            `<div style="font-size:12.5px;font-weight:700;color:#9a3e20;margin-bottom:6px;">Artifact: ${escapeHtml(art.title)}${langBadge}</div>` +
            (art.url
              ? `<div style="margin-bottom:6px;font-size:12px;"><a href="${escapeHtml(art.url)}" style="color:#b8502b;text-decoration:underline;">${escapeHtml(art.url)}</a></div>`
              : '') +
            (art.content
              ? `<pre style="margin:0;padding:10px;background:#ffffff;border:1px solid #e7ded4;border-radius:6px;overflow-x:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;color:#1c1917;white-space:pre-wrap;">${escapeHtml(art.content)}</pre>`
              : '') +
            `</div>`,
        );
      }
    }

    if (options.includeToolCalls && !options.forEmailClipboard && turn.toolCalls.length > 0) {
      parts.push(
        `<details style="margin:10px 0;padding:8px 12px;background:#faf7f2;border:1px solid #e7ded4;border-radius:6px;font-size:12.5px;color:#57534e;">` +
          `<summary style="cursor:pointer;font-weight:600;color:#44403c;">Tool calls (${turn.toolCalls.length})</summary>` +
          `<ul style="margin:8px 0 0 0;padding-left:18px;">`,
      );
      for (const tc of turn.toolCalls) {
        parts.push(
          `<li style="margin:3px 0;"><strong>${escapeHtml(tc.name)}</strong>` +
            (tc.summary ? ` — ${escapeHtml(tc.summary)}` : '') +
            `</li>`,
        );
      }
      parts.push(`</ul></details>`);
    }

    if (turn.modelImages.length > 0) {
      parts.push(`<div style="margin-top:10px;">`);
      for (const img of turn.modelImages) {
        if (!img.url) continue;
        const src = assets?.byUrl.get(img.url) ?? img.url;
        const alt = escapeHtml(img.title || 'Image');
        parts.push(
          `<div style="margin:6px 0;"><img src="${escapeHtml(src)}" alt="${alt}" referrerpolicy="no-referrer" style="max-width:100%;height:auto;border-radius:6px;border:1px solid #e7ded4;" /></div>`,
        );
      }
      parts.push(`</div>`);
    }

    if (turn.citations.length > 0) {
      parts.push(
        `<div style="margin-top:12px;padding-top:8px;border-top:1px solid #f5f0ea;font-size:12px;color:#57534e;">` +
          `<div style="font-weight:600;margin-bottom:4px;">Sources</div><ul style="margin:0;padding-left:18px;">`,
      );
      for (const cite of turn.citations) {
        const label = escapeHtml(cite.title || cite.domain || cite.url);
        parts.push(
          `<li style="margin:2px 0;"><a href="${escapeHtml(cite.url)}" style="color:#b8502b;text-decoration:underline;">${label}</a></li>`,
        );
      }
      parts.push(`</ul></div>`);
    }

    parts.push(`</div>`);
  }

  parts.push(`</div>`);
  return parts.join('\n');
}

export async function formatChatToStandaloneHtml(
  chat: ChatRecord,
  options: ExportOptions,
  assets?: AssetResolutionMap,
): Promise<string> {
  const fragment = await buildRichChatHtmlFragment(
    chat,
    {
      includeThinking: options.includeThinking,
      includeToolCalls: options.includeToolCalls,
      forEmailClipboard: false,
    },
    assets,
  );

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="no-referrer" />
  <title>${escapeHtml(chat.title)} — Claude Chat Export</title>
  <style>
    body {
      margin: 0;
      padding: 32px 20px;
      background: #faf7f2;
      color: #1c1917;
      display: flex;
      justify-content: center;
    }
    main {
      width: 100%;
      max-width: 840px;
      background: #ffffff;
      padding: 32px;
      border-radius: 12px;
      border: 1px solid #e7ded4;
      box-shadow: 0 1px 3px rgba(28, 25, 23, 0.05);
    }
    pre {
      white-space: pre-wrap;
      word-break: break-word;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      main {
        border: none;
        box-shadow: none;
        padding: 0;
        max-width: none;
      }
    }
  </style>
</head>
<body>
  <main>
${fragment}
  </main>
</body>
</html>
`;
}
