import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

beforeEach(() => {
  const storage = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (val?: string) {
    if (val !== undefined) this.returnValue = val;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

describe('Claude Manager App UI integration', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.history.replaceState({}, '', '/manager.html?demo=1');
    let meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'color-scheme');
      meta.setAttribute('content', 'light dark');
      document.head.appendChild(meta);
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
  });

  function setInputValue(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setSelectValue(select: HTMLSelectElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    setter?.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  it('renders demo chats, filters by Artifacts/Model/search, and persists selection', async () => {
    await act(async () => {
      root.render(<App />);
    });

    const rows = () => container.querySelectorAll('.chat-row');
    expect(rows()).toHaveLength(5);

    // Select first chat
    const firstCheckbox = container.querySelector('.chat-row .row-checkbox-wrap') as HTMLElement;
    await act(async () => {
      firstCheckbox.click();
    });
    expect(container.textContent).toContain('1 selected');

    // Filter by Artifacts chip
    const artifactsChip = Array.from(container.querySelectorAll<HTMLButtonElement>('.chip')).find(
      (b) => b.textContent?.includes('Artifacts'),
    )!;
    await act(async () => {
      artifactsChip.click();
    });
    expect(rows()).toHaveLength(2);
    expect(container.textContent).toContain('1 selected');

    // Filter by Model dropdown
    const modelSelect = container.querySelector(
      'select[aria-label="Filter by model"]',
    ) as HTMLSelectElement;
    await act(async () => {
      setSelectValue(modelSelect, 'claude-sonnet-4-6');
    });
    expect(rows()).toHaveLength(1);
    expect(container.textContent).toContain('Archive pipeline');

    // Reset filters and test invalid regex banner
    const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reset'),
    )!;
    await act(async () => {
      resetBtn.click();
    });
    expect(rows()).toHaveLength(5);

    const searchInput = container.querySelector(
      'input[aria-label="Search chats"]',
    ) as HTMLInputElement;
    const regexBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === '.*',
    )!;
    await act(async () => {
      regexBtn.click();
      setInputValue(searchInput, '[bad');
    });
    expect(container.querySelector('.regex-error-banner')?.textContent).toContain('Invalid regex');
  });

  it('opens split preview with Artifact card, collapsible tool calls, pasted attachment, and Copy for email', async () => {
    const writeSpy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: writeSpy, writeText: writeSpy },
    });

    await act(async () => {
      root.render(<App />);
    });

    // Click the 4th demo chat (has SVG widget artifact, tool call, and pasted attachment)
    const rows = container.querySelectorAll<HTMLElement>('.chat-row');
    await act(async () => {
      rows[3].click();
    });

    expect(container.querySelector('.preview-pane')).not.toBeNull();
    expect(container.querySelector('.artifact-card')?.textContent).toContain(
      'archive_two_stage_pipeline',
    );
    expect(container.querySelector('.tool-calls-box')?.textContent).toContain('Tool calls (1)');
    expect(container.querySelector('.pasted-attachment-box')?.textContent).toContain(
      'worker-timeout.log',
    );

    const copyBtn = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.preview-toolbar button'),
    ).find((b) => b.textContent?.includes('Copy for email'))!;
    await act(async () => {
      copyBtn.click();
    });

    expect(writeSpy).toHaveBeenCalledTimes(1);
  });

  it('opens DeleteDialog with starred exclusion toggle and deletes unstarred chats', async () => {
    await act(async () => {
      root.render(<App />);
    });

    const selectAllBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Select all (5)'),
    )!;
    await act(async () => {
      selectAllBtn.click();
    });

    const bulkDeleteBtn = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.bulk-actions button'),
    ).find((b) => b.textContent?.includes('Delete'))!;
    await act(async () => {
      bulkDeleteBtn.click();
    });

    const deleteDialog = container.querySelector('dialog[open]') as HTMLDialogElement;
    expect(deleteDialog).not.toBeNull();
    expect(deleteDialog.textContent).toContain('2 starred chats are in this selection');
    expect(deleteDialog.textContent).toContain('Delete 3 chats?');

    const confirmBtn = deleteDialog.querySelector('.btn-danger') as HTMLButtonElement;
    await act(async () => {
      confirmBtn.click();
    });

    expect(container.querySelectorAll('.chat-row')).toHaveLength(2);
  });

  it('opens ExportDialog with non-Artifact tool calls unchecked by default', async () => {
    await act(async () => {
      root.render(<App />);
    });

    const rows = container.querySelectorAll<HTMLElement>('.chat-row');
    await act(async () => {
      rows[0].click();
    });

    const exportBtn = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.preview-toolbar button'),
    ).find((b) => b.textContent?.includes('Export'))!;
    await act(async () => {
      exportBtn.click();
    });

    const exportDialog = container.querySelector('dialog[open]') as HTMLDialogElement;
    expect(exportDialog).not.toBeNull();
    expect(exportDialog.textContent).toContain('Export 1 chat');
    const checkboxes = Array.from(
      exportDialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    );
    expect(checkboxes).toHaveLength(3);
    expect(checkboxes[0].checked).toBe(true); // includeThinking
    expect(checkboxes[1].checked).toBe(false); // includeToolCalls
    expect(checkboxes[2].checked).toBe(false); // downloadImages
  });

  it('updates <meta name="color-scheme"> via SettingsDialog', async () => {
    await act(async () => {
      root.render(<App />);
    });

    const settingsBtn = container.querySelector(
      'button[aria-label="Settings and shortcuts"]',
    ) as HTMLButtonElement;
    await act(async () => {
      settingsBtn.click();
    });

    const darkBtn = Array.from(
      container.querySelectorAll<HTMLButtonElement>('dialog[open] button'),
    ).find((b) => b.textContent === 'Dark')!;
    await act(async () => {
      darkBtn.click();
    });

    expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe(
      'dark',
    );
    expect(localStorage.getItem('color-scheme')).toBe('dark');
  });
});
