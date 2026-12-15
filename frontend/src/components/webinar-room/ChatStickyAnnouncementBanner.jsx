import React from 'react';
import { Pin, ExternalLink } from 'lucide-react';

function isSafeHttpUrl(url) {
  return /^https?:\/\/.+/i.test(String(url || '').trim());
}

export default function ChatStickyAnnouncementBanner({ announcement, currentTime = 0 }) {
  if (!announcement || !announcement.enabled) return null;

  const text = String(announcement.text || '').trim();
  if (!text) return null;

  const triggerSec = Math.max(0, Number(announcement.trigger_seconds || 0));
  if (Number(currentTime || 0) < triggerSec) return null;

  const rawUrl = String(announcement.cta_url || '').trim();
  const safeUrl = isSafeHttpUrl(rawUrl) ? rawUrl : '';
  const ctaLabel = String(announcement.cta_label || '').trim() || 'Acessar link';

  return (
    <div
      data-testid="chat-sticky-announcement"
      style={{
        padding: '10px 12px',
        background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.22), rgba(30, 41, 59, 0.96))',
        borderBottom: '1px solid rgba(129, 140, 248, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 7px',
            borderRadius: '999px',
            background: 'rgba(99, 102, 241, 0.3)',
            border: '1px solid rgba(129, 140, 248, 0.45)',
            color: '#c7d2fe',
            fontSize: '10.5px',
            fontWeight: 700,
            flexShrink: 0,
            marginTop: '1px',
          }}
        >
          <Pin size={10} />
          <span>Fixado</span>
        </span>
        <p style={{ margin: 0, fontSize: '12.5px', color: '#f8fafc', lineHeight: 1.4, fontWeight: 500 }}>
          {text}
        </p>
      </div>

      {safeUrl && (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="chat-sticky-announcement-cta"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '6px 12px',
            borderRadius: '8px',
            background: '#4f46e5',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 700,
            textDecoration: 'none',
            alignSelf: 'flex-start',
          }}
        >
          <span>{ctaLabel}</span>
          <ExternalLink size={12} />
        </a>
      )}
    </div>
  );
}
