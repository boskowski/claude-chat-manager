import { describe, expect, it } from 'vitest';
import { isAllowedClaudeFileUrl } from './imageHosts';
import { safeSetHtml, stripUnresolvableImages } from './sanitize';

describe('imageHosts and sanitize', () => {
  it('allows only https://claude.ai/api/ file URLs', () => {
    expect(
      isAllowedClaudeFileUrl('https://claude.ai/api/org-1/files/file-1/preview'),
    ).toBe(true);
    expect(isAllowedClaudeFileUrl('http://claude.ai/api/org-1/files/file-1/preview')).toBe(false);
    expect(isAllowedClaudeFileUrl('https://claude.ai/chat/123')).toBe(false);
    expect(isAllowedClaudeFileUrl('https://evil.example.com/tracker.png')).toBe(false);
    expect(isAllowedClaudeFileUrl('javascript:alert(1)')).toBe(false);
  });

  it('strips non-Claude image tags and dangerous XSS elements', async () => {
    const stripped = stripUnresolvableImages(
      '<p>Hi</p><img src="https://evil.example/x.png" alt="Logo"/><img src="https://claude.ai/api/o/files/f/preview" alt="OK"/>',
    );
    expect(stripped).toContain('[Image: Logo]');
    expect(stripped).toContain('https://claude.ai/api/o/files/f/preview');

    const el = document.createElement('div');
    await safeSetHtml(
      el,
      '<p>Safe</p><script>window.__xss=1</script><a href="javascript:alert(1)">Bad</a><a href="https://example.com">Good</a>',
    );
    expect(el.querySelector('script')).toBeNull();
    expect(el.textContent).toContain('Safe');
    const links = el.querySelectorAll('a');
    expect(links[0].getAttribute('href')).toBeNull();
    expect(links[1].getAttribute('target')).toBe('_blank');
    expect(links[1].getAttribute('rel')).toBe('noopener noreferrer');
  });
});
