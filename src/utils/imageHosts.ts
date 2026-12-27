/**
 * Validates that an image/file URL points strictly to Claude's authenticated API
 * origin (https://claude.ai/api/...) so the manager never issues unintended
 * third-party image requests when rendering untrusted Markdown or attachments.
 */
export function isAllowedClaudeFileUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'claude.ai' && parsed.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}
