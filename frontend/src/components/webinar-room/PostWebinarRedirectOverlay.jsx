import React, { useState, useEffect } from 'react';
import { ExternalLink, Clock } from 'lucide-react';

function isSafeRedirectUrl(url) {
  const cleaned = String(url || '').trim();
  return /^https?:\/\/.+/i.test(cleaned);
}

export default function PostWebinarRedirectOverlay({
  videoEnded = false,
  redirectConfig,
  onRedirect,
}) {
  const enabled = Boolean(redirectConfig?.enabled);
  const rawUrl = String(redirectConfig?.url || '').trim();
  const safeUrl = isSafeRedirectUrl(rawUrl) ? rawUrl : '';
  const initialDelay = Math.max(0, Math.min(60, Number(redirectConfig?.delay_seconds ?? 5)));
  const message =
    String(redirectConfig?.message || '').trim() ||
    'A transmissão foi encerrada! Redirecionando você agora...';

  const [cancelled, setCancelled] = useState(false);
  const [remaining, setRemaining] = useState(initialDelay);

  const active = Boolean(videoEnded && enabled && safeUrl && !cancelled);

  useEffect(() => {
    if (!active) return undefined;
    setRemaining(initialDelay);

    if (initialDelay === 0) {
      if (onRedirect) onRedirect(safeUrl);
      else window.location.assign(safeUrl);
      return undefined;
    }

    const timer = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (onRedirect) onRedirect(safeUrl);
          else window.location.assign(safeUrl);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [active, initialDelay, safeUrl, onRedirect]);

  useEffect(() => {
    if (!active) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') setCancelled(true);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [active]);

  if (!active) return null;

  return (
    <div
      data-testid="post-webinar-redirect-backdrop"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(2, 6, 23, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        data-testid="post-webinar-redirect-modal"
        style={{
          width: '100%',
          maxWidth: '440px',
          background: '#0f172a',
          border: '1px solid rgba(99, 102, 241, 0.45)',
          borderRadius: '16px',
          padding: '28px 24px',
          color: '#f8fafc',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <div style={{ width: '48px', height: '48px', borderRadius: '999px', background: 'rgba(79, 70, 229, 0.2)', border: '1px solid rgba(129, 140, 248, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#818cf8' }}>
          <Clock size={22} />
        </div>
        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#ffffff' }}>
          Transmissão Encerrada
        </h3>
        <p style={{ margin: 0, fontSize: '13.5px', color: '#cbd5e1', lineHeight: 1.5 }}>
          {message}
        </p>
        <div
          data-testid="post-webinar-redirect-countdown"
          style={{ fontSize: '14px', fontWeight: 700, color: '#a5b4fc', background: 'rgba(79, 70, 229, 0.16)', border: '1px solid rgba(129, 140, 248, 0.3)', padding: '6px 14px', borderRadius: '999px' }}
        >
          Redirecionando em {remaining}s...
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', width: '100%', marginTop: '6px' }}>
          <button
            type="button"
            onClick={() => setCancelled(true)}
            data-testid="btn-cancel-post-redirect"
            style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid rgba(148, 163, 184, 0.35)', background: 'transparent', color: '#cbd5e1', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
          >
            Ficar na sala
          </button>
          <a
            href={safeUrl}
            data-testid="btn-go-post-redirect-now"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px', borderRadius: '10px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '13px', fontWeight: 700, textDecoration: 'none', cursor: 'pointer' }}
          >
            <span>Ir agora</span>
            <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </div>
  );
}
