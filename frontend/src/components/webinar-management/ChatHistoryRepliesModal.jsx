import React, { useEffect } from 'react';
import { MessageSquare, ShieldCheck, X } from 'lucide-react';

export default function ChatHistoryRepliesModal({
  isOpen,
  parentMsg,
  replies = [],
  formatDateTime,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !parentMsg) return null;

  return (
    <div
      data-testid="history-replies-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10065,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="history-replies-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '85vh',
          background: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: '#eef2ff',
                color: '#4f46e5',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MessageSquare size={17} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
                Respostas ao Comentário ({replies.length})
              </h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Mensagem original de {parentMsg.authorName}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar respostas"
            data-testid="btn-close-history-replies-x"
            style={{
              border: 'none',
              background: '#f1f5f9',
              color: '#475569',
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '14px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
              <strong style={{ fontSize: '13px', color: '#0f172a' }}>{parentMsg.authorName}</strong>
              <span style={{ fontSize: '11.5px', color: '#64748b' }}>{formatDateTime(parentMsg.timestamp)}</span>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
              {parentMsg.text}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {replies.map((rep) => {
              const isModReply = Boolean(rep.isModerator);
              return (
                <div
                  key={rep.id}
                  data-testid={isModReply ? `history-reply-moderator-${rep.id}` : `history-reply-${rep.id}`}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: isModReply ? '#eff6ff' : '#f8fafc',
                    borderLeft: isModReply ? '3px solid #2563eb' : '3px solid #cbd5e1',
                    fontSize: '13px',
                    color: isModReply ? '#1e3a8a' : '#334155',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <strong style={{ color: isModReply ? '#1d4ed8' : '#0f172a' }}>{rep.authorName}</strong>
                    {isModReply && (
                      <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '1px 7px', borderRadius: '999px', background: '#dbeafe', color: '#1d4ed8', border: '1px solid #93c5fd', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <ShieldCheck size={10} /> Moderador
                      </span>
                    )}
                    <span style={{ color: '#64748b', fontSize: '11px' }}>({formatDateTime(rep.timestamp)})</span>
                  </div>
                  <div style={{ color: isModReply ? '#1e3a8a' : '#334155', whiteSpace: 'pre-wrap' }}>{rep.text}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            background: '#f8fafc',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-cancel"
            data-testid="btn-close-history-replies"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
