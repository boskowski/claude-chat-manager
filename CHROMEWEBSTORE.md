# Chrome Web Store Listing — Chat Manager for Claude

> Last Updated: 2026-12-28

## Store Listing

**Extension Name** [REQUIRED]
Chat Manager for Claude

**Short Description** [REQUIRED]
Search, filter, preview, export, star, and bulk-delete your Claude.ai conversations in a dedicated manager tab.

**Detailed Description** [REQUIRED]
Manage, search, export, and clean up your Claude.ai conversations from one dedicated browser tab without altering the Claude website.

FEATURES
• Full-text search across chat titles, message bodies, Artifacts, and pasted text attachments, with highlighted snippets, title-only mode, exact "phrases", -exclude terms, and regular expressions
• Smart filters for date ranges, starred status, conversation length, Claude model, code blocks, files and images, Artifacts, Projects, and currently selected chats
• Automatic workspace detection with an organization switcher when your account belongs to multiple Claude organizations
• Persistent multi-selection across filter changes, Shift+Click range selection, Select all matching, Invert selection, and keyboard navigation (/, j/k, x, Enter, Esc)
• Split-pane preview with match highlighting, match jumper, collapsible thinking traces, inline Artifact cards, collapsible tool calls and pasted attachments, and one-click Copy for email formatted cleanly for Gmail
• Export one or many chats to Markdown, JSON, or standalone HTML as a single file, ZIP archive, or directly into a local folder, with optional thinking blocks, tool calls, and image downloads
• Bulk star, unstar, and permanent delete with exact-count confirmation, starred-chat protection, optional JSON backup before deleting, and live cancelable progress
• Light, Dark, and System color themes

HOW TO USE
1. Sign in to https://claude.ai in your browser.
2. Click the Chat Manager for Claude toolbar icon or press Alt+Shift+C to open the manager tab.
3. Wait for your conversation list to load, then search, filter, preview, export, or clean up chats.
4. Use Pause, Resume, or Refresh at any time to control syncing while the manager tab is open.

PRIVACY
Chat Manager for Claude is local-only and open source. Your conversations are stored strictly on your device and are never sent to the developer or any third-party server. The extension includes no ads, analytics, or tracking, and does not modify pages on claude.ai.

PERMISSIONS
• Access to claude.ai — reads your conversation list, Projects, and messages while you are signed in, downloads conversation images only when you export with image saving enabled, and applies star, unstar, or delete actions you explicitly request.

DISCLAIMER
Unofficial, independent open-source extension. Not affiliated with, endorsed by, or sponsored by Anthropic.

SUPPORT
Found a bug or have a suggestion? Open an issue at https://github.com/boskowski/claude-chat-manager/issues or email boskowski@carpkingdom.com.

Version 1.0.0 — Initial public release for the Chrome Web Store.

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Browse, search, filter, preview, export, star, and delete a user's own Claude.ai conversations in a dedicated browser tab.

**Primary Language** [REQUIRED]
English

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon (CWS) [REQUIRED] | 128×128 PNG | ✅ Ready | `public/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 RGB24 PNG | ✅ Ready | `store-assets/screenshot-1-split-view.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 RGB24 PNG | ✅ Ready | `store-assets/screenshot-2-dark-filters.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 RGB24 PNG | ✅ Ready | `store-assets/screenshot-3-export.png` |
| Screenshot 4 [RECOMMENDED] | 1280×800 RGB24 PNG | ✅ Ready | `store-assets/screenshot-4-delete.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 RGB24 PNG | ✅ Ready | `store-assets/promo-440x280.png` |
| Marquee Promo Tile | 1400×560 | ⬜ Optional | — |

### Screenshot Notes
- `screenshot-1-split-view.png`: Light theme overview showing chat list, multi-selection bulk action bar, filter controls, and split-pane conversation preview with code block, inline Artifact card, citations, and Copy for email / Export actions.
- `screenshot-2-dark-filters.png`: Dark theme with active Project/Artifact filters, multi-selection toolbar, and conversation preview showing an inline SVG widget Artifact, collapsible tool call, and pasted text attachment.
- `screenshot-3-export.png`: Light theme with three chats selected and the Export dialog open (Markdown, JSON, HTML; Save to folder or Download ZIP; thinking/tool/image options).
- `screenshot-4-delete.png`: Dark theme with three chats selected and the permanent Bulk Delete confirmation dialog open (starred-chat protection toggle, JSON backup toggle, and exact-count confirmation).
- All screenshots are generated from synthetic demo data (`manager.html?demo=1`) with no personal account data.

---

## Permissions Justification

`manifest.json` requests **zero** API `"permissions"` (no `tabs`, no `storage`, no `<all_urls>`). Only one scoped `host_permissions` entry is declared:

| Permission | Type | Justification |
|------------|------|---------------|
| `https://claude.ai/*` | host_permissions | Required to read the signed-in user's Claude organizations, Projects, conversation list, and message contents into the dedicated manager tab; to download conversation images from `claude.ai` when the user exports chats with image saving enabled; and to send star, unstar, and delete requests explicitly triggered by the user. No content scripts are injected into `claude.ai`. |

---

## Privacy & Data Use

### Data Collection

**Does the extension handle user data?** Yes — strictly locally on the user's device, directly between the user's browser and `https://claude.ai`. Zero data is transmitted to the developer or third parties.

| Data Type | Handled? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|----------|-------------------------|---------|---------------------------|
| Personally identifiable info | No | No | — | No |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | No (uses the browser's existing `claude.ai` session without reading passwords, cookies, or tokens) | No | — | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | No | No | — | No |
| Website content | Yes (reads the user's Claude.ai chat titles, Projects, messages, Artifacts, attachments, and exported images) | No (stored locally in browser storage; only user-triggered star/unstar and delete requests are sent back to `https://claude.ai`) | Search, filter, preview, copy, export, star, and delete the user's own Claude.ai chats locally | No |

### Remote Code Declaration
- **Are you using remote code?** No. All JavaScript, CSS, and assets are bundled inside the extension package.

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`https://github.com/boskowski/claude-chat-manager/blob/main/PRIVACY.md`

---

## Distribution

- **Visibility:** Public
- **Regions:** All regions
- **EU DSA Status (Chrome Web Store):** Non-trader (free personal open-source extension)

---

## Developer Info

- **Publisher Name** [REQUIRED]: boskowski
- **Contact Email** [REQUIRED]: `boskowski@carpkingdom.com`
- **Support URL** [RECOMMENDED]: `https://github.com/boskowski/claude-chat-manager/issues`
- **Homepage URL** [RECOMMENDED]: `https://github.com/boskowski/claude-chat-manager`

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-28 | Initial public release for the Chrome Web Store | Draft |

---

## Review Notes (Copy into CWS Review Notes)

```
Testing instructions for reviewers:
1. Sign in to a Claude account at https://claude.ai (ensure at least one conversation exists).
2. Click the "Chat Manager for Claude" toolbar icon or press Alt+Shift+C.
3. A dedicated manager tab opens and syncs your conversation list and Projects locally.
4. Test search, filters (date, starred, model, code, files, Artifacts, Projects), split-pane preview, "Copy for email", Export (Markdown/JSON/HTML), Star/Unstar, and Delete (deletion requires explicit confirmation).
5. Clicking the toolbar icon again focuses the existing manager tab.
6. Offline UI preview without a Claude account: open chrome-extension://<extension-id>/manager.html?demo=1 to inspect all UI features with synthetic sample data.
7. The extension injects zero content scripts into claude.ai, collects zero analytics, and transmits no data to any developer or third-party server.
```

### Known Issues / Limitations
- Requires an active browser session signed in to `https://claude.ai` in the same browser profile.
- Uses Claude.ai's web endpoints; if Anthropic changes web endpoint structures, an extension update may be required.

### Rejection History
<!--
| Date | Reason | Fix Applied | Resubmitted |
|------|--------|-------------|-------------|
-->
