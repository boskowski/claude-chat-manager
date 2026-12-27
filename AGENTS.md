# AGENTS.md — Rules and Facts for Coding Agents

## Project
- **Scope:** Chrome and Microsoft Edge Manifest V3 browser extension (`Chat Manager for Claude`) to browse, search, filter, preview, star, copy for Gmail, export, and permanently delete chats from `https://claude.ai`. Unofficial open-source project (MIT).
- **Target environment:** Local unpacked build (`dist/`) for Google Chrome and Microsoft Edge. Zero DOM modifications on `claude.ai` (no `content_scripts`).
- **Organization model:** Filters `/api/organizations` to chat-capable organizations (`capabilities.includes('chat')`), auto-selects the active chat org, shows an org switcher only when multiple chat orgs exist, and scopes IndexedDB caches per `orgId`.

## Commands
- `npm install` — install dependencies.
- `npm run icons` — regenerate `public/icons/icon-{16,48,128}.png` via [scripts/generate-icons.mjs](scripts/generate-icons.mjs).
- `npm test` — run Vitest unit and React DOM integration tests (`src/**/*.test.ts(x)`).
- `npm run build` — run `tsc --noEmit && vite build` into `dist/`.
- `npm run pack` — build `dist/` and package a clean release ZIP into `release/`.
- Demo mode (offline UI verification without touching real Claude data): `npx vite preview --host 127.0.0.1 --port 4173` and open `http://127.0.0.1:4173/manager.html?demo=1`.

## Layout
- `public/manifest.json` — MV3 manifest (`action` without `default_popup`, `Alt+Shift+C` command, zero API `permissions`, scoped `host_permissions` only for `https://claude.ai/*`).
- `public/theme-init.js` — synchronous script loaded in `manager.html` `<head>` to prevent color-scheme FOUC under MV3 CSP.
- `public/icons/` — generated RGBA PNGs (`icon-16.png`, `icon-48.png`, `icon-128.png`).
- `manager.html` — dedicated full-tab manager entry page.
- `src/background/service-worker.ts` — stateless MV3 service worker; opens or focuses `manager.html` on toolbar icon click or command.
- `src/types/chat.ts` — canonical types (`ClaudeOrganization`, `ChatRecord`, `ChatTurn`, `ChatArtifact`, `ChatToolCall`, `ChatAttachment`, `FilterState`, `ExportOptions`, `SyncStatus`, `BatchProgress`).
- `src/claude/` — Claude.ai web API layer:
  - `errors.ts` — `ClaudeAuthError` (401/403/Cloudflare challenge detection) and `ClaudeApiError`.
  - `parser.ts` — organization filtering, model label formatting, active-branch tree walker (`current_leaf_message_uuid` -> `parent_message_uuid`), thinking raw + summaries, Artifacts (`artifacts`, `Artifact`, `visualize:show_widget`), non-Artifact tool calls + paired `tool_result`, files/images, pasted text attachments, citations, and precomputed facets.
  - `client.ts` — authenticated `fetch(..., { credentials: 'include' })` wrapper with adaptive retry/backoff on `429`/`5xx`, offset pagination, bulk `delete_many` with single-DELETE fallback, and `PUT ?rendering_mode=raw` starring.
- `src/db/store.ts` — org-scoped IndexedDB (`claude-chat-manager-db` v1) persistence and list reconciliation.
- `src/sync/syncEngine.ts` — two-stage sync (runs only while manager tab is open; stops on `beforeunload`).
- `src/search/` — `queryParser.ts` and `filterEngine.ts` (date range, starred, length, model, project, code/files/artifacts facets, `selectedOnly`, snippets across messages/Artifacts/pasted text, sorting).
- `src/export/` — `filename.ts`, `markdown.ts` (YAML frontmatter), `json.ts`, `html.ts` (standalone archival HTML + Gmail inline-styled fragment), `clipboard.ts`, `exporter.ts` (single file, ZIP via `fflate`, File System Access API `showDirectoryPicker`).
- `src/utils/` — `imageHosts.ts` (`https://claude.ai/api/` allowlist), `sanitize.ts` (native `Element.setHTML()` + lazy `DOMPurify` fallback + DOM highlights), `theme.ts`, `demoData.ts`.
- `src/manager/` — React 19 UI (`App.tsx`, `styles.css`, `components/*`).

## Verified Claude.ai Web API Endpoints (2026-12-27)
- `GET /api/organizations` — list organizations (`uuid`, `name`, `capabilities`). Filter by `capabilities.includes('chat')`.
- `GET /api/organizations/{orgId}/projects?include_harmony_projects=true` — list projects (`uuid`, `name`).
- `GET /api/organizations/{orgId}/chat_conversations?limit=50&offset={N}` — newest-first paginated conversation list (`uuid`, `name`, `model`, `is_starred`, `is_archived`, `platform`, `project`, `created_at`, `updated_at`).
- `GET /api/organizations/{orgId}/chat_conversations/{uuid}?tree=True&rendering_mode=messages&render_all_tools=true` — full conversation tree (`current_leaf_message_uuid`, `chat_messages[]`).
- `PUT /api/organizations/{orgId}/chat_conversations/{uuid}?rendering_mode=raw` — body `{ is_starred: boolean }` to star/unstar.
- `POST /api/organizations/{orgId}/chat_conversations/delete_many` — body `{ conversation_uuids: string[] }` for bulk delete; returns `{ deleted, deleted_copies, failed, failed_error_codes }`. Fallback: `DELETE /api/organizations/{orgId}/chat_conversations/{uuid}`.
- Uploaded images/files resolve relative to `https://claude.ai` (e.g. `https://claude.ai/api/{orgId}/files/{fileUuid}/preview`).
- On `401`, `403`, or Cloudflare challenge (`cf-mitigated: challenge` / HTML interstitial), pause sync and prompt the user to open `https://claude.ai` and retry.

## Extension & Web UI Rules
- **MV3 strictness:** Never add inline `<script>`, inline event handlers, `eval()`, `<all_urls>`, or global mutable state in `service-worker.ts`. Use `async`/`await`.
- **No DOM injection:** Keep `claude.ai` untouched (no `content_scripts`).
- **Dialogs:** Use native `<dialog>` opened with `showModal()`. Do not add `role="dialog"`, `aria-modal`, or body `overflow: hidden`. Keep `overscroll-behavior: contain` on `dialog:modal` and `overflow: hidden; overscroll-behavior: contain` on `dialog::backdrop`. Focus `Cancel` (`autoFocus`) in destructive dialogs. Reset `dialog.returnValue = ''` on close.
- **Theme:** Keep `<meta name="color-scheme" content="light dark">` synced with `:root` `color-scheme` and `light-dark()` warm terracotta tokens.
- **Sanitization:** Use `safeSetHtml()` (native `Element.setHTML()` with lazy `DOMPurify` fallback matching `KEEP_CONTENT: false`, `ALLOW_ARIA_ATTR: false`, `ALLOW_DATA_ATTR: false`).
- **Folder export gesture:** Call `window.showDirectoryPicker()` immediately before any `await` in `exportChatsToFolder()`.

## Verification
- Run `npm test && npm run build` after code changes.
- Never mutate, star, or delete real user chats on `claude.ai` during automated testing.
- For visual verification in headless Edge without touching user profiles, use an isolated `--user-data-dir=/tmp/...` with `manager.html?demo=1` and delete the temp directory afterward.
