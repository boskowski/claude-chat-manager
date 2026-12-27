# Chat Manager for Claude

Manifest V3 browser extension for **Google Chrome** and **Microsoft Edge** to browse, search, filter, preview, star, copy for Gmail, export, and bulk-delete conversations from `https://claude.ai` in a dedicated manager tab.

> Unofficial, independent open-source project. Not affiliated with, endorsed by, or sponsored by Anthropic.

## Features

- Dedicated full-tab manager opened from the browser toolbar icon or `Alt+Shift+C` (zero DOM modifications or content scripts on `claude.ai`).
- Automatic organization detection: filters `/api/organizations` to chat-capable organizations (ignoring API-only orgs) and shows an organization switcher when multiple chat organizations exist.
- Two-stage sync while the manager tab is open: loads the full chat list and Projects immediately, then indexes active conversation branches locally into org-scoped IndexedDB with Pause/Resume and Refresh controls.
- Active-branch tree resolution: walks `parent_message_uuid` from `current_leaf_message_uuid` back to root so edited and regenerated chats match the `claude.ai` UI.
- Full-text search across titles, messages, Artifacts, and pasted text attachments, with highlighted snippets, Title-only toggle, exact `"phrases"`, `-exclude` terms, and Regex mode (`.*`).
- Filters for date range (presets + custom From/To), starred state, conversation length, Claude model, code blocks, files/images, Artifacts, Projects, and `Selected (N)`.
- Persistent multi-selection across search/filter changes with `Shift+Click` range select, `Select all matching`, `Invert`, and keyboard navigation (`/`, `j`/`k`, `x`, `Enter`, `Esc`).
- Split-pane chat preview with match highlighting, match jumper, collapsible thinking traces or thinking summaries, inline Artifact cards, collapsible non-Artifact tool calls, collapsible pasted text attachments, and one-click **Copy for email** (inline-styled HTML for Gmail).
- Export single or multiple chats to Markdown (`.md` with YAML frontmatter), JSON (`.json`), or Standalone HTML (`.html`), packaged as a single file, ZIP archive, or saved directly to a local folder. Optional toggles for thinking blocks, non-Artifact tool calls, and downloading/embedding images.
- Permanent deletion using Claude's `delete_many` batch endpoint (with single-DELETE fallback), exact-count confirmation, starred-chat exclusion toggle, optional JSON backup before deleting, collapsible review list, live progress, and Cancel support.

## Privacy

All synced conversation data stays strictly on your device in browser-local IndexedDB storage. The extension uses zero analytics, zero third-party servers, and minimal host permission (`https://claude.ai/*`).

## Build & Test

```bash
npm install
npm run icons
npm test
npm run build
```

## Install Unpacked (Chrome or Microsoft Edge)

1. Run `npm install && npm run icons && npm run build`.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) in a profile signed in to `https://claude.ai`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `dist/` directory.
5. Click the **Chat Manager for Claude** toolbar icon (or press `Alt+Shift+C`).

## Offline Demo Mode

Preview the UI with synthetic sample data without signing in to Claude:

```bash
npm run build
npx vite preview --host 127.0.0.1 --port 4173
```

Open `http://127.0.0.1:4173/manager.html?demo=1`.

## License

MIT
