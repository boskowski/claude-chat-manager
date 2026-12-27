import { describe, expect, it, vi } from 'vitest';
import { ClaudeClient } from './client';
import { ClaudeAuthError } from './errors';

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('ClaudeClient', () => {
  it('filters API-only orgs and throws ClaudeAuthError on 403 / Cloudflare challenge', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse([
          { uuid: 'api-org', name: 'Console', capabilities: ['api'] },
          { uuid: 'chat-org', name: 'Pro', capabilities: ['chat', 'claude_pro'] },
        ]),
      )
      .mockResolvedValueOnce(
        new Response('<html><title>Just a moment...</title></html>', {
          status: 403,
          headers: { 'content-type': 'text/html', 'cf-mitigated': 'challenge' },
        }),
      );

    const client = new ClaudeClient({ fetchImpl: fetchMock });
    const orgs = await client.listOrganizations();
    expect(orgs).toHaveLength(1);
    expect(orgs[0].id).toBe('chat-org');

    await expect(client.listOrganizations()).rejects.toBeInstanceOf(ClaudeAuthError);
  });

  it('paginates conversations with offset and supports incremental early stop', async () => {
    const page1 = Array.from({ length: 2 }, (_, i) => ({
      uuid: `c-${i + 1}`,
      name: `Chat ${i + 1}`,
      updated_at: `2026-12-2${7 - i}T10:00:00Z`,
    }));
    const page2 = [
      { uuid: 'c-3', name: 'Chat 3', updated_at: '2026-12-20T10:00:00Z' },
    ];

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(page1))
      .mockResolvedValueOnce(jsonResponse(page2));

    const client = new ClaudeClient({ fetchImpl: fetchMock });
    const res = await client.listAllConversations('org-1', { pageSize: 2 });
    expect(res.items.map((i) => i.id)).toEqual(['c-1', 'c-2', 'c-3']);
    expect(res.partial).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('offset=2');
  });

  it('uses delete_many with conversation_uuids and falls back to DELETE on failure', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      // First test: delete_many succeeds with partial refusal
      .mockResolvedValueOnce(
        jsonResponse({
          deleted: ['c-1'],
          failed: ['c-2'],
          failed_error_codes: { 'c-2': 'locked' },
        }),
      )
      // Second test: delete_many returns 400 -> fallback to individual DELETE
      .mockResolvedValueOnce(new Response('Bad Request', { status: 400 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const client = new ClaudeClient({ fetchImpl: fetchMock });
    const deletedLocal: string[] = [];
    const res1 = await client.deleteConversations(
      'org-1',
      [
        { id: 'c-1', title: 'One' },
        { id: 'c-2', title: 'Two' },
      ],
      { onDeletedIds: (ids) => { deletedLocal.push(...ids); } },
    );

    expect(res1.succeeded).toBe(1);
    expect(res1.failed).toHaveLength(1);
    expect(res1.failed[0].error).toContain('locked');
    expect(deletedLocal).toEqual(['c-1']);

    const firstInit = fetchMock.mock.calls[0][1];
    expect(firstInit?.method).toBe('POST');
    expect(JSON.parse(String(firstInit?.body))).toEqual({
      conversation_uuids: ['c-1', 'c-2'],
    });

    const res2 = await client.deleteConversations('org-1', [{ id: 'c-3', title: 'Three' }]);
    expect(res2.succeeded).toBe(1);
    expect(fetchMock.mock.calls[2][1]?.method).toBe('DELETE');
    expect(String(fetchMock.mock.calls[2][0])).toContain('/chat_conversations/c-3');
  });

  it('stars chats via PUT ?rendering_mode=raw with is_starred payload', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ uuid: 'c-1', is_starred: true }));

    const client = new ClaudeClient({ fetchImpl: fetchMock });
    const res = await client.setStarred('org-1', [{ id: 'c-1', title: 'One' }], true);

    expect(res.succeeded).toBe(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://claude.ai/api/organizations/org-1/chat_conversations/c-1?rendering_mode=raw',
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ is_starred: true });
  });
});
