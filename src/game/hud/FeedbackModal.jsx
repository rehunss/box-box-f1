import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FEEDBACK_CATEGORIES,
  buildFeedbackPayload,
  collectDiagnostics,
  submitFeedback,
} from '../feedback/feedbackService.js';
import { HUD_FONT, INK, SETTINGS_THEME, cardStyle, unskewStyle } from './hudTheme.js';

export function FeedbackModal({
  open = false,
  onClose,
  diagnosticsContext = {},
}) {
  const [category, setCategory] = useState('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(null); // { tone: 'success'|'error'|'info', text, url }
  const [copied, setCopied] = useState(false);
  const lastSubmittedRef = useRef(0);

  const diag = useMemo(() => {
    if (!open) return null;
    return collectDiagnostics(diagnosticsContext);
  }, [open, diagnosticsContext]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const stopLeak = (event) => {
    event.stopPropagation();
  };

  const handleCopyReport = () => {
    const built = buildFeedbackPayload({
      category,
      message: message.trim() || '(no message entered yet)',
      contact,
      includeDiagnostics,
      diagnostics: diag,
    });
    if (built.ok) {
      navigator.clipboard?.writeText?.(built.text).catch(() => {});
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const result = await submitFeedback(
        {
          category,
          message,
          contact,
          includeDiagnostics,
          diagnostics: diag,
        },
        {
          lastSubmittedMs: lastSubmittedRef.current,
          nowMs: Date.now(),
        },
      );
      if (!result.ok) {
        if (result.code === 'COOLDOWN') {
          setStatus({
            tone: 'error',
            text: `Please wait ${result.retryAfterSec ?? 15}s before sending again.`,
          });
        } else {
          setStatus({
            tone: 'error',
            text: result.error || 'Could not send feedback. Try Copy Report below.',
          });
        }
        return;
      }

      lastSubmittedRef.current = result.submittedAt ?? Date.now();
      if (result.mode === 'endpoint') {
        setStatus({ tone: 'success', text: 'Feedback sent! Thanks for helping improve BOX BOX.' });
        setMessage('');
      } else {
        if (result.url && typeof window !== 'undefined') {
          window.open(result.url, '_blank', 'noopener,noreferrer');
        }
        setStatus({
          tone: 'success',
          text:
            result.mode === 'github_issue'
              ? 'Opened a pre-filled GitHub Issue! If your browser blocked the popup, use the link below.'
              : 'Opened the feedback form! If your browser blocked the popup, use the link below.',
          url: result.url || '',
        });
      }
    } catch {
      setStatus({
        tone: 'error',
        text: 'Network error while sending feedback. Use Copy Report to share it manually.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const statusPalette =
    status?.tone === 'success'
      ? { bg: '#064e3b', border: '#22c55e', fg: '#ecfdf5' }
      : { bg: '#7f1d1d', border: '#ef4444', fg: '#fef2f2' };

  return (
    <div
      data-testid="feedback-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Send Feedback"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      onKeyDown={stopLeak}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(8, 12, 18, 0.76)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
        fontFamily: HUD_FONT,
        userSelect: 'none',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 'min(96vw, 520px)',
          maxHeight: 'min(92dvh, 620px)',
          background: SETTINGS_THEME.surface,
          border: `4px solid ${SETTINGS_THEME.cardBorder}`,
          boxShadow: `8px 8px 0 ${INK}`,
          borderRadius: '10px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: SETTINGS_THEME.textPrimary,
        }}
      >
        {/* Header */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderBottom: `3px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '9px', fontWeight: 900, letterSpacing: '0.16em', color: SETTINGS_THEME.highlight }}>
              BOX BOX · PLAYER FEEDBACK
            </div>
            <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.06em', lineHeight: 1.05 }}>
              SEND FEEDBACK
            </div>
          </div>
          <button
            type="button"
            data-testid="feedback-close-btn"
            onClick={() => onClose?.()}
            style={{
              ...cardStyle,
              background: '#ef4444',
              color: '#ffffff',
              padding: '6px 14px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: '11.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
            }}
          >
            <span style={{ ...unskewStyle, display: 'inline-block' }}>CLOSE</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          className="boxbox-scroll"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          {/* Category Pills */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.1em', color: SETTINGS_THEME.textMuted }}>
              CATEGORY
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {FEEDBACK_CATEGORIES.map((cat) => {
                const active = cat.id === category;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`feedback-cat-${cat.id}`}
                    onClick={() => setCategory(cat.id)}
                    style={{
                      minHeight: '32px',
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: `2px solid ${active ? '#38bdf8' : INK}`,
                      background: active ? '#38bdf8' : '#1f2937',
                      color: active ? INK : '#e2e8f0',
                      fontFamily: 'inherit',
                      fontSize: '10px',
                      fontWeight: 900,
                      letterSpacing: '0.06em',
                      cursor: 'pointer',
                    }}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Textarea */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.1em', color: SETTINGS_THEME.textMuted }}>
                MESSAGE
              </span>
              <span style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8' }}>
                {message.length} / 1500
              </span>
            </span>
            <textarea
              data-testid="feedback-message-input"
              maxLength={1500}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={stopLeak}
              placeholder="Report a bug, physics tweak, track idea, or multiplayer hiccup..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                resize: 'vertical',
                padding: '9px 11px',
                borderRadius: '7px',
                border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                background: '#0c111a',
                color: '#f8fafc',
                fontFamily: 'inherit',
                fontSize: '13px',
                fontWeight: 600,
                lineHeight: 1.4,
                userSelect: 'text',
              }}
            />
          </label>

          {/* Optional Contact */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.1em', color: SETTINGS_THEME.textMuted }}>
              CONTACT (OPTIONAL — DISCORD / EMAIL)
            </span>
            <input
              type="text"
              data-testid="feedback-contact-input"
              maxLength={120}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              onKeyDown={stopLeak}
              placeholder="Optional handle or email for follow-up"
              style={{
                minHeight: '38px',
                padding: '6px 11px',
                borderRadius: '7px',
                border: `2px solid ${SETTINGS_THEME.cardBorder}`,
                background: '#0c111a',
                color: '#f8fafc',
                fontFamily: 'inherit',
                fontSize: '12.5px',
                fontWeight: 600,
                userSelect: 'text',
              }}
            />
          </label>

          {/* Opt-in Auto Diagnostics */}
          <div
            style={{
              background: SETTINGS_THEME.card,
              border: `2px solid ${SETTINGS_THEME.cardBorder}`,
              borderRadius: '7px',
              padding: '8px 11px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.07em', color: '#f1f5f9' }}>
              <input
                type="checkbox"
                checked={includeDiagnostics}
                onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#22c55e', cursor: 'pointer' }}
              />
              INCLUDE AUTO-DIAGNOSTICS
            </label>
            {diag && (
              <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#cbd5e1', paddingLeft: '24px' }}>
                v{diag.appVersion} · {diag.physicsMode} · {diag.viewport} · {diag.glyphFamily}
              </div>
            )}
          </div>

          {/* Status Banner */}
          {status && (
            <div
              data-testid="feedback-status-banner"
              style={{
                background: statusPalette.bg,
                border: `2px solid ${statusPalette.border}`,
                color: statusPalette.fg,
                borderRadius: '7px',
                padding: '8px 11px',
                fontSize: '11.5px',
                fontWeight: 800,
                lineHeight: 1.35,
              }}
            >
              <div>{status.text}</div>
              {status.url && (
                <a
                  href={status.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-block',
                    marginTop: '5px',
                    color: '#ffd22b',
                    fontWeight: 900,
                    textDecoration: 'underline',
                  }}
                >
                  OPEN FEEDBACK LINK ↗
                </a>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div
          style={{
            background: SETTINGS_THEME.headerBg,
            borderTop: `2.5px solid ${SETTINGS_THEME.cardBorder}`,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            data-testid="feedback-copy-btn"
            onClick={handleCopyReport}
            style={{
              minHeight: '36px',
              padding: '6px 13px',
              borderRadius: '6px',
              border: `2px solid ${INK}`,
              background: copied ? '#22c55e' : '#334155',
              color: copied ? INK : '#f8fafc',
              fontFamily: 'inherit',
              fontSize: '10.5px',
              fontWeight: 900,
              letterSpacing: '0.07em',
              cursor: 'pointer',
            }}
          >
            {copied ? 'COPIED!' : 'COPY REPORT'}
          </button>

          <button
            type="submit"
            data-testid="feedback-submit-btn"
            disabled={submitting}
            style={{
              minHeight: '36px',
              padding: '6px 18px',
              borderRadius: '6px',
              border: `2px solid ${INK}`,
              background: '#22c55e',
              color: INK,
              fontFamily: 'inherit',
              fontSize: '11.5px',
              fontWeight: 900,
              letterSpacing: '0.08em',
              cursor: submitting ? 'wait' : 'pointer',
              opacity: submitting ? 0.7 : 1,
            }}
          >
            {submitting ? 'SENDING...' : 'SEND FEEDBACK'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default FeedbackModal;
