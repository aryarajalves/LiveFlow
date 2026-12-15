import React, { useEffect } from 'react';
import { Sparkles, X, BarChart2, FileDown, Pin } from 'lucide-react';

export default function MeetLiveEngagementModal({
  isOpen,
  onClose,
  engagementConfig = null,
  liveActivePoll = null,
  liveReleasedHandoutIds = [],
  liveStickyAnnouncement = null,
  onLaunchPoll,
  onClosePoll,
  onToggleHandout,
  onToggleSticky,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cfg = engagementConfig || {};
  const polls = Array.isArray(cfg.polls) ? cfg.polls : [];
  const handouts = Array.isArray(cfg.handouts) ? cfg.handouts : [];
  const configuredSticky = cfg.sticky_announcement?.text ? cfg.sticky_announcement : null;

  return (
    <div
      data-testid="meet-live-engagement-backdrop"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10040,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="meet-live-engagement-modal"
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '84vh',
          overflowY: 'auto',
          background: '#0f172a',
          border: '1px solid rgba(99, 102, 241, 0.45)',
          borderRadius: '16px',
          padding: '22px',
          color: '#f8fafc',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} color="#818cf8" />
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Engajamento ao Vivo</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="btn-close-live-engagement"
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* 1. Enquetes Interativas */}
        <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.75)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '13px', fontWeight: 700, color: '#a5b4fc' }}>
            <BarChart2 size={15} />
            <span>Enquetes Interativas ({polls.length})</span>
          </div>
          {polls.length === 0 ? (
            <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
              Nenhuma enquete pré-cadastrada. Adicione enquetes na aba "Engajamento & Replay" ao editar este webinar.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {polls.map((poll) => {
                const isActive = liveActivePoll?.id === poll.id;
                return (
                  <div key={poll.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155' }}>
                    <span style={{ fontSize: '12.5px', color: '#e2e8f0' }}>{poll.question}</span>
                    {isActive ? (
                      <button
                        type="button"
                        onClick={onClosePoll}
                        data-testid={`btn-close-live-poll-${poll.id}`}
                        style={{ padding: '5px 10px', borderRadius: '7px', border: 'none', background: '#dc2626', color: '#fff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Encerrar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLaunchPoll(poll)}
                        data-testid={`btn-launch-live-poll-${poll.id}`}
                        style={{ padding: '5px 10px', borderRadius: '7px', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Lançar na Tela
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Materiais para Download */}
        <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.75)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '13px', fontWeight: 700, color: '#6ee7b7' }}>
            <FileDown size={15} />
            <span>Materiais para Download ({handouts.length})</span>
          </div>
          {handouts.length === 0 ? (
            <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
              Nenhum material cadastrado. Suba PDFs ou arquivos na aba "Engajamento & Replay".
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {handouts.map((h) => {
                const isReleased = Boolean(h.release_on_start || liveReleasedHandoutIds.includes(h.id));
                return (
                  <div key={h.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155' }}>
                    <div style={{ fontSize: '12.5px', color: '#e2e8f0' }}>
                      {h.title}
                      {h.release_on_start && <span style={{ marginLeft: '6px', fontSize: '10.5px', color: '#34d399' }}>(Desde o início)</span>}
                    </div>
                    {!h.release_on_start && (
                      <button
                        type="button"
                        onClick={() => onToggleHandout(h.id, !isReleased)}
                        data-testid={`btn-toggle-live-handout-${h.id}`}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: 'none',
                          background: isReleased ? '#475569' : '#059669',
                          color: '#fff',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isReleased ? 'Ocultar' : 'Liberar para Todos'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Anúncio Fixado no Topo do Chat */}
        <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(30, 41, 59, 0.75)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', fontSize: '13px', fontWeight: 700, color: '#fcd34d' }}>
            <Pin size={15} />
            <span>Anúncio Fixado no Topo do Chat</span>
          </div>
          {!configuredSticky ? (
            <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
              Nenhum anúncio configurado. Preencha na aba "Engajamento & Replay" do webinar.
            </p>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', borderRadius: '8px', background: '#0f172a', border: '1px solid #334155' }}>
              <span style={{ fontSize: '12.5px', color: '#e2e8f0' }}>{configuredSticky.text}</span>
              <button
                type="button"
                onClick={() => onToggleSticky(liveStickyAnnouncement ? null : { ...configuredSticky, enabled: true, offset_seconds: 0 })}
                data-testid="btn-toggle-live-sticky"
                style={{
                  padding: '5px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  background: liveStickyAnnouncement ? '#475569' : '#d97706',
                  color: '#fff',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {liveStickyAnnouncement ? 'Desafixar' : 'Fixar no Chat'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
