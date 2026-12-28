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

All synced conversation data stays strictly on your device in browser-local IndexedDB storage. The extension uses zero analytics, zero third-party servers, and minimal host permission (`https://claude.ai/*`). See [PRIVACY.md](PRIVACY.md).

## Install (Chrome or Microsoft Edge)

### Option 1: From GitHub Releases (recommended, no build required)

1. Download the latest `chat-manager-for-claude-v*.zip` archive from the [Releases page](https://github.com/boskowski/claude-chat-manager/releases/latest).
2. Extract the ZIP archive into a permanent folder on your computer (for example `~/Extensions/chat-manager-for-claude`). Do not delete this folder after installing.
3. Open `chrome://extensions` (Google Chrome) or `edge://extensions` (Microsoft Edge) in a browser profile signed in to `https://claude.ai`.
4. Enable **Developer mode** (top-right in Chrome, left sidebar in Edge).
5. Click **Load unpacked** and select the extracted folder (the folder containing `manifest.json`).
6. Pin the **Chat Manager for Claude** icon to the toolbar and click it, or press `Alt+Shift+C`.

> **Updating:** Download the new release ZIP, extract its contents over the same folder, then click the reload icon on the extension card in `chrome://extensions` or `edge://extensions`.

### Option 2: Build from Source

```bash
git clone https://github.com/boskowski/claude-chat-manager.git
cd claude-chat-manager
npm install
npm test
npm run build
```

Then follow steps 3–6 above and select the generated `dist/` folder when clicking **Load unpacked**.

Run `npm run pack` to create a release ZIP in `release/`.

## Offline Demo Mode

Preview the UI with synthetic sample data without signing in to Claude:

```bash
npm run build
npx vite preview --host 127.0.0.1 --port 4173
```

Open `http://127.0.0.1:4173/manager.html?demo=1`.

## License

[MIT](LICENSE)
