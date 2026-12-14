import React, { useEffect, useState } from 'react';
import { Clock, ShieldCheck, Sparkles, Send, Trash2 } from 'lucide-react';

export function formatVideoOffset(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ClearChatConfirmModal({ isOpen, clearing, onCancel, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onEsc = (e) => { if (e.key === 'Escape' && !clearing) onCancel(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, clearing, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="confirm-clear-chat-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '20px' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="confirm-clear-chat-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '400px', width: '100%', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '24px', boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)' }}
      >
        <h4 style={{ margin: '0 0 8px', color: '#0f172a', fontSize: '17px', fontWeight: 700 }}>Limpar histórico do chat?</h4>
        <p style={{ margin: '0 0 20px', color: '#475569', fontSize: '13.5px', lineHeight: 1.5 }}>
          Essa ação apagará permanentemente todas as mensagens salvas do Chat Geral e do Chat Admins desta reunião.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" onClick={onCancel} disabled={clearing} data-testid="btn-cancel-clear-chat" className="btn-modal-cancel">
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={clearing}
            data-testid="btn-confirm-clear-chat"
            style={{ padding: '9px 16px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 700, cursor: 'pointer' }}
          >
            {clearing ? 'Limpando...' : 'Confirmar Limpeza'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function PromoteToScriptConfirmModal({ isOpen, message, onCancel, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onEsc = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, onCancel]);

  if (!isOpen || !message) return null;

  const offsetSec = message.videoOffsetSeconds != null ? Number(message.videoOffsetSeconds) : 15;

  return (
    <div
      data-testid="promote-script-confirm-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10070, padding: '20px' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="promote-script-confirm-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '450px', width: '100%', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px', boxShadow: '0 24px 60px rgba(15, 23, 42, 0.3)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <Sparkles size={18} style={{ color: '#4f46e5' }} />
          <h4 style={{ margin: 0, color: '#0f172a', fontSize: '16.5px', fontWeight: 700 }}>Adicionar ao Roteiro do Chat?</h4>
        </div>
        <div style={{ padding: '12px 14px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <strong style={{ fontSize: '13px', color: '#0f172a' }}>{message.authorName}</strong>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: 600, color: '#4f46e5' }}>
              <Clock size={12} /> {formatVideoOffset(offsetSec)} do vídeo
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '13px', color: '#334155', lineHeight: 1.45 }}>{message.text}</p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" onClick={onCancel} data-testid="btn-cancel-promote-script" className="btn-modal-cancel">
            Cancelar
          </button>
          <button type="button" onClick={() => onConfirm(message)} data-testid="btn-confirm-promote-script" className="btn-modal-primary">
            Confirmar Uso no Roteiro
          </button>
        </div>
      </div>
    </div>
  );
}

export function ModeratorReplyModal({ isOpen, targetMessage, submitting, onCancel, onSubmit }) {
  const [authorName, setAuthorName] = useState('Equipe de Suporte');
  const [replyText, setReplyText] = useState('');
  const [saveToScript, setSaveToScript] = useState(false);

  useEffect(() => {
    if (isOpen && targetMessage) {
      setAuthorName('Equipe de Suporte');
      setReplyText(`@${targetMessage.authorName} `);
      setSaveToScript(false);
    }
  }, [isOpen, targetMessage]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onEsc = (e) => { if (e.key === 'Escape' && !submitting) onCancel(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, submitting, onCancel]);

  if (!isOpen || !targetMessage) return null;

  const handleFormSubmit = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!replyText.trim()) return;
    onSubmit({
      authorName: authorName.trim() || 'Equipe de Suporte',
      text: replyText.trim(),
      parentUid: targetMessage.id,
      videoOffsetSeconds: targetMessage.videoOffsetSeconds != null ? Number(targetMessage.videoOffsetSeconds) : null,
      saveToScript,
    });
  };

  return (
    <div
      data-testid="moderator-reply-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10075, padding: '20px' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="moderator-reply-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '480px', width: '100%', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px', boxShadow: '0 24px 60px rgba(15, 23, 42, 0.3)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <ShieldCheck size={19} style={{ color: '#059669' }} />
          <h4 style={{ margin: 0, color: '#0f172a', fontSize: '16.5px', fontWeight: 700 }}>Responder como Moderador</h4>
        </div>

        <div style={{ padding: '10px 12px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '14px', fontSize: '12.5px', color: '#475569' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <strong style={{ color: '#0f172a' }}>{targetMessage.authorName}</strong>
            <span
              data-testid="moderator-reply-video-offset"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', fontWeight: 600, color: targetMessage.videoOffsetSeconds != null ? '#4338ca' : '#64748b' }}
            >
              <Clock size={11} />{' '}
              {targetMessage.videoOffsetSeconds != null
                ? `${formatVideoOffset(targetMessage.videoOffsetSeconds)} (${targetMessage.videoOffsetSeconds}s) do vídeo`
                : 'Sem minutagem'}
            </span>
          </div>
          <div>{targetMessage.text}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
          <div style={{ width: '100%' }}>
            <label className="input-label" style={{ display: 'block', marginBottom: '4px' }}>Nome do Moderador</label>
            <input
              type="text"
              className="text-input"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              autoComplete="off"
              style={{ width: '100%', boxSizing: 'border-box' }}
              data-testid="input-moderator-reply-author"
            />
          </div>
          <div style={{ width: '100%' }}>
            <label className="input-label" style={{ display: 'block', marginBottom: '4px' }}>Resposta (aparece ao vivo para todos na transmissão)</label>
            <textarea
              rows={3}
              className="text-input"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              autoComplete="off"
              required
              style={{ width: '100%', boxSizing: 'border-box' }}
              data-testid="input-moderator-reply-text"
            />
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={saveToScript}
              onChange={(e) => setSaveToScript(e.target.checked)}
              data-testid="checkbox-save-reply-to-script"
            />
            <span>Salvar também no Roteiro do Chat (para sessões futuras)</span>
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <button type="button" onClick={onCancel} disabled={submitting} data-testid="btn-cancel-moderator-reply" className="btn-modal-cancel">
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleFormSubmit}
              disabled={submitting || !replyText.trim()}
              data-testid="btn-send-moderator-reply"
              className="btn-modal-primary"
            >
              <Send size={14} />
              <span>{submitting ? 'Enviando...' : 'Enviar Resposta ao Vivo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DeleteChatMessageConfirmModal({ isOpen, message, deleting, onCancel, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onEsc = (e) => { if (e.key === 'Escape' && !deleting) onCancel(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, deleting, onCancel]);

  if (!isOpen || !message) return null;

  return (
    <div
      data-testid="delete-history-msg-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10080, padding: '20px' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="delete-history-msg-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '440px', width: '100%', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px', boxShadow: '0 24px 60px rgba(15, 23, 42, 0.3)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <Trash2 size={18} style={{ color: '#dc2626' }} />
          <h4 style={{ margin: 0, color: '#0f172a', fontSize: '16.5px', fontWeight: 700 }}>Excluir mensagem completa?</h4>
        </div>
        <div style={{ padding: '10px 12px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '12px', fontSize: '13px', color: '#334155' }}>
          <strong style={{ color: '#0f172a', display: 'block', marginBottom: '4px' }}>{message.authorName}</strong>
          <span>{message.text}</span>
        </div>
        <p style={{ margin: '0 0 18px', color: '#475569', fontSize: '13px', lineHeight: 1.5 }}>
          Esta ação apagará permanentemente a mensagem e eventuais respostas vinculadas na thread.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" onClick={onCancel} disabled={deleting} data-testid="btn-cancel-delete-history-msg" className="btn-modal-cancel">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm(message)}
            disabled={deleting}
            data-testid="btn-confirm-delete-history-msg"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 700, cursor: 'pointer' }}
          >
            <Trash2 size={14} />
            <span>{deleting ? 'Excluindo...' : 'Excluir Mensagem'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
