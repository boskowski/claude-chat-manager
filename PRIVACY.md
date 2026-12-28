# Privacy Policy for Chat Manager for Claude

**Last updated:** 2026-12-28

Chat Manager for Claude is an independent, open-source browser extension for Google Chrome and Microsoft Edge. It is not affiliated with, endorsed by, or sponsored by Anthropic.

## What Data the Extension Accesses

When you open the Chat Manager tab while signed in to `https://claude.ai`, the extension reads your Claude conversation data through your active browser session:

- Chat-capable organization names and IDs (used to scope your local cache and let you switch workspaces if you belong to multiple Claude organizations)
- Project names and IDs associated with your conversations
- Conversation titles, IDs, timestamps, starred status, and Claude model labels
- Active-branch conversation messages, thinking traces or summaries, Artifacts, tool calls and results, citations, pasted text attachments, and uploaded file or image metadata
- Image files hosted on `https://claude.ai/api/*`, displayed when you preview a conversation and downloaded only when you export conversations with the "Download and include images" option enabled
- Your chosen appearance theme (System, Light, or Dark)

## How Data Is Stored

- All synced conversation data is stored **locally on your device** inside your browser's extension storage (`IndexedDB`), isolated per Claude organization, to enable fast offline search and filtering.
- Your theme preference is stored locally in `localStorage`.
- The extension does **not** operate any backend server, cloud sync, analytics, telemetry, crash reporting, or advertising service.

## How Data Is Used

Your conversation data is used solely to provide the extension's core features on your device:

- Listing, searching, filtering, and previewing your Claude conversations
- Copying formatted conversations to your clipboard for email
- Exporting conversations to Markdown, JSON, or HTML files on your device
- Starring, unstarring, or permanently deleting conversations on `https://claude.ai` when you explicitly trigger those actions

## Network Requests and Third-Party Services

The extension communicates **only** with `https://claude.ai/*` using your browser's existing session. It does not inject content scripts into `claude.ai`, and no data is ever transmitted to the developer or to any third party.

## Data Sharing and Sale

Chat Manager for Claude does not sell, rent, transfer, or share user data with any third party, and does not use user data for advertising, profiling, or creditworthiness purposes.

## Data Retention and Deletion

- Cached conversation data remains on your device only until you clear it or uninstall the extension.
- You can erase all locally cached conversation data at any time by opening **Settings -> Clear local cache** inside the extension.
- Uninstalling the extension removes all extension-local storage from your browser.
- Exported files are saved only to locations you choose on your own computer.

## Changes to This Policy

If the extension's data practices change, this policy will be updated in the public repository with a new "Last updated" date.

## Contact

For privacy questions or support:

- Email: `boskowski@carpkingdom.com`
- Issue tracker: `https://github.com/boskowski/claude-chat-manager/issues`
