import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FolderKanban,
  Layers,
  Loader2,
  Paperclip,
  Star,
  StarOff,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatArtifact, ChatRecord } from '../../types/chat';
import { isAllowedClaudeFileUrl } from '../../utils/imageHosts';
import {
  applyDomHighlights,
  renderMarkdownToRawHtml,
  safeSetHtml,
} from '../../utils/sanitize';

interface MarkdownBlockProps {
  markdown: string;
  highlightRegex: RegExp | null;
  onRendered?: () => void;
}

function MarkdownBlock({ markdown, highlightRegex, onRendered }: MarkdownBlockProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const el = ref.current;
    if (!el) return;

    const raw = renderMarkdownToRawHtml(markdown);
    void safeSetHtml(el, raw).then(() => {
      if (cancelled || !ref.current) return;
      applyDomHighlights(ref.current, highlightRegex);
      onRendered?.();
    });

    return () => {
      cancelled = true;
    };
  }, [markdown, highlightRegex, onRendered]);

  return <div ref={ref} className="md-content" />;
}

interface ArtifactBlockProps {
  artifact: ChatArtifact;
  highlightRegex: RegExp | null;
  onRendered?: () => void;
}

function ArtifactBlock({ artifact, highlightRegex, onRendered }: ArtifactBlockProps) {
  const codeRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = codeRef.current;
    if (!el) return;
    el.textContent = artifact.content;
    applyDomHighlights(el, highlightRegex);
    onRendered?.();
  }, [artifact.content, highlightRegex, onRendered]);

  const handleCopyArtifact = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="artifact-card">
      <div className="artifact-header">
        <div className="artifact-title-group">
          <Layers size={14} aria-hidden="true" />
          <span className="artifact-title-text" title={artifact.title}>
            {artifact.title}
          </span>
          {artifact.language && <span className="badge">{artifact.language}</span>}
        </div>
        <div className="artifact-actions">
          {artifact.url && (
            <a
              href={artifact.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={12} />
              Open
            </a>
          )}
          {artifact.content && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void handleCopyArtifact()}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
      </div>
      {artifact.content && <pre ref={codeRef} className="artifact-code" />}
    </div>
  );
}

interface PreviewPaneProps {
  chat: ChatRecord;
  highlightRegex: RegExp | null;
  loadingBody: boolean;
  onClose: () => void;
  onToggleStar: (chat: ChatRecord) => void;
  onCopyEmail: (chat: ChatRecord) => Promise<boolean>;
  onExportSingle: (chat: ChatRecord) => void;
  onDeleteSingle: (chat: ChatRecord) => void;
  onRetryHydrate: (chat: ChatRecord) => void;
}

export function PreviewPane({
  chat,
  highlightRegex,
  loadingBody,
  onClose,
  onToggleStar,
  onCopyEmail,
  onExportSingle,
  onDeleteSingle,
  onRetryHydrate,
}: PreviewPaneProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [matchCount, setMatchCount] = useState(0);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [copiedFlash, setCopiedFlash] = useState(false);

  const recountMatches = () => {
    const container = bodyRef.current;
    if (!container) return;
    const hits = Array.from(container.querySelectorAll<HTMLElement>('mark.search-hit'));
    setMatchCount(hits.length);
    setActiveMatchIdx((prev) => {
      if (hits.length === 0) return 0;
      return prev >= hits.length ? 0 : prev;
    });
  };

  useEffect(() => {
    setActiveMatchIdx(0);
    const timer = window.setTimeout(recountMatches, 60);
    return () => window.clearTimeout(timer);
  }, [chat.id, chat.turns, highlightRegex]);

  useEffect(() => {
    const container = bodyRef.current;
    if (!container) return;
    const hits = Array.from(container.querySelectorAll<HTMLElement>('mark.search-hit'));
    hits.forEach((h, i) => {
      h.classList.toggle('active', i === activeMatchIdx);
    });
    const current = hits[activeMatchIdx];
    if (current && typeof current.scrollIntoView === 'function') {
      current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeMatchIdx, matchCount]);

  const jumpMatch = (delta: number) => {
    if (matchCount === 0) return;
    setActiveMatchIdx((prev) => (prev + delta + matchCount) % matchCount);
  };

  const handleCopy = async () => {
    const ok = await onCopyEmail(chat);
    if (ok) {
      setCopiedFlash(true);
      window.setTimeout(() => setCopiedFlash(false), 1800);
    }
  };

  return (
    <aside className="preview-pane" aria-label="Chat preview">
      <div className="preview-header">
        <div className="preview-header-top">
          <h2 className="preview-title">{chat.title}</h2>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close preview"
            title="Close preview (Esc)"
          >
            <X size={16} />
          </button>
        </div>

        <div className="preview-meta-row">
          <span>Updated {new Date(chat.updatedAt).toLocaleString()}</span>
          <span>
            {chat.turnCount} {chat.turnCount === 1 ? 'turn' : 'turns'}
          </span>
          {chat.wordCount > 0 && <span>{chat.wordCount.toLocaleString()} words</span>}
          {chat.modelLabel && (
            <span className="badge badge-model" title={chat.model}>
              {chat.modelLabel}
            </span>
          )}
          {chat.starred && (
            <span className="badge">
              <Star size={10} /> Starred
            </span>
          )}
          {chat.project && (
            <span className="badge badge-project">
              <FolderKanban size={10} /> {chat.project.name ?? 'Project'}
            </span>
          )}
        </div>

        <div className="preview-toolbar">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => void handleCopy()}
            disabled={loadingBody}
            title="Copy formatted HTML ready to paste into Gmail"
          >
            {copiedFlash ? <Check size={14} /> : <Copy size={14} />}
            {copiedFlash ? 'Copied for email' : 'Copy for email'}
          </button>

          <a
            href={chat.url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={14} />
            Open in Claude
          </a>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onToggleStar(chat)}
          >
            {chat.starred ? <StarOff size={14} /> : <Star size={14} />}
            {chat.starred ? 'Unstar' : 'Star'}
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onExportSingle(chat)}
          >
            <Download size={14} />
            Export
          </button>

          <button
            type="button"
            className="btn btn-sm btn-danger-ghost"
            onClick={() => onDeleteSingle(chat)}
          >
            <Trash2 size={14} />
            Delete
          </button>
        </div>
      </div>

      {highlightRegex && matchCount > 0 && (
        <div className="match-nav">
          <span>
            Match <strong>{activeMatchIdx + 1}</strong> of <strong>{matchCount}</strong>
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => jumpMatch(-1)}
            aria-label="Previous match"
          >
            <ChevronUp size={14} />
            Prev
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => jumpMatch(1)}
            aria-label="Next match"
          >
            <ChevronDown size={14} />
            Next
          </button>
        </div>
      )}

      <div ref={bodyRef} className="preview-body">
        {loadingBody ? (
          <div className="empty-state">
            <Loader2 size={24} className="spin" />
            <p>Loading conversation turns from Claude…</p>
          </div>
        ) : chat.indexStatus === 'error' && chat.turns.length === 0 ? (
          <div className="empty-state">
            <h2>Could not load chat body</h2>
            <p>{chat.indexError ?? 'An error occurred while loading turns.'}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onRetryHydrate(chat)}
            >
              Retry loading chat
            </button>
          </div>
        ) : chat.turns.length === 0 ? (
          <div className="empty-state">
            <p>No message turns found in this conversation.</p>
          </div>
        ) : (
          chat.turns.map((turn, idx) => {
            const mediaAttachments = turn.userAttachments.filter(
              (att) => att.kind !== 'pasted_text',
            );
            const pastedAttachments = turn.userAttachments.filter(
              (att) => att.kind === 'pasted_text',
            );

            return (
              <div key={turn.id || idx} className="turn-group">
                {(turn.userText || turn.userAttachments.length > 0) && (
                  <div className="turn-card user">
                    <div className="turn-role">
                      <span>You</span>
                      {turn.timestamp && (
                        <span className="turn-ts">
                          {new Date(turn.timestamp).toLocaleString()}
                        </span>
                      )}
                    </div>
                    {turn.userText && (
                      <MarkdownBlock
                        markdown={turn.userText}
                        highlightRegex={highlightRegex}
                        onRendered={recountMatches}
                      />
                    )}
                    {mediaAttachments.length > 0 && (
                      <div className="attachments-grid">
                        {mediaAttachments.map((att, aIdx) =>
                          att.url ? (
                            <a
                              key={aIdx}
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="attachment-thumb"
                            >
                              {att.kind === 'image' && isAllowedClaudeFileUrl(att.url) && (
                                <img
                                  src={att.url}
                                  alt={att.title ?? 'Attachment'}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <span>{att.title ?? 'Attachment'}</span>
                            </a>
                          ) : (
                            <div key={aIdx} className="attachment-thumb">
                              <span>
                                <Paperclip size={11} style={{ marginRight: 4 }} />
                                {att.title ?? 'File'}
                              </span>
                            </div>
                          ),
                        )}
                      </div>
                    )}
                    {pastedAttachments.map((att, pIdx) => (
                      <details key={pIdx} className="pasted-attachment-box">
                        <summary>
                          Attachment: {att.title ?? 'Pasted text'}
                          {att.sizeBytes ? ` (${att.sizeBytes.toLocaleString()} bytes)` : ''}
                        </summary>
                        {att.extractedContent && (
                          <pre className="pasted-attachment-content">{att.extractedContent}</pre>
                        )}
                      </details>
                    ))}
                  </div>
                )}

                <div className="turn-card model">
                  <div className="turn-role">
                    <span>Claude</span>
                  </div>

                  {turn.thinkingText && (
                    <details className="thinking-box">
                      <summary>
                        {turn.thinkingIsSummary ? 'Thinking summary' : 'Thinking process'}
                      </summary>
                      <div className="thinking-content">
                        <MarkdownBlock
                          markdown={turn.thinkingText}
                          highlightRegex={highlightRegex}
                          onRendered={recountMatches}
                        />
                      </div>
                    </details>
                  )}

                  {turn.modelText && (
                    <MarkdownBlock
                      markdown={turn.modelText}
                      highlightRegex={highlightRegex}
                      onRendered={recountMatches}
                    />
                  )}

                  {turn.artifacts.map((art, aIdx) => (
                    <ArtifactBlock
                      key={art.id || aIdx}
                      artifact={art}
                      highlightRegex={highlightRegex}
                      onRendered={recountMatches}
                    />
                  ))}

                  {turn.toolCalls.length > 0 && (
                    <details className="tool-calls-box">
                      <summary>
                        <Wrench size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                        Tool calls ({turn.toolCalls.length})
                      </summary>
                      <ul className="tool-calls-list">
                        {turn.toolCalls.map((tc, tIdx) => (
                          <li key={tc.id || tIdx} className="tool-call-item">
                            <div className="tool-call-head">
                              <span>{tc.name}</span>
                              {tc.summary && (
                                <span className="tool-call-summary" title={tc.summary}>
                                  — {tc.summary}
                                </span>
                              )}
                            </div>
                            {tc.outputPreview && (
                              <pre className="tool-call-output">{tc.outputPreview}</pre>
                            )}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {turn.modelImages.length > 0 && (
                    <div className="attachments-grid">
                      {turn.modelImages.map((img, iIdx) =>
                        img.url ? (
                          <a
                            key={iIdx}
                            href={img.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="attachment-thumb"
                          >
                            {isAllowedClaudeFileUrl(img.url) && (
                              <img
                                src={img.url}
                                alt={img.title ?? 'Image'}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <span>{img.title ?? 'Image'}</span>
                          </a>
                        ) : null,
                      )}
                    </div>
                  )}

                  {turn.citations.length > 0 && (
                    <div className="citations-box">
                      <div className="citations-title">Sources</div>
                      <ul className="citations-list">
                        {turn.citations.map((cite, cIdx) => (
                          <li key={cIdx}>
                            <a href={cite.url} target="_blank" rel="noopener noreferrer">
                              {cite.title || cite.domain || cite.url}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
