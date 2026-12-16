import React, { useState } from 'react';
import { Clock, ShieldCheck, Reply, Trash2, MessageSquare } from 'lucide-react';
import { formatVideoOffset } from './ChatHistoryActionModals';
import ChatHistoryRepliesModal from './ChatHistoryRepliesModal';

export default function ChatHistoryMessageCard({
  msg,
  replies = [],
  isRecordedMode = false,
  onReply,
  onPromote,
  onDelete,
  formatDateTime,
}) {
  const [repliesModalOpen, setRepliesModalOpen] = useState(false);
  const reactEntries = Object.entries(msg.reactions || {}).filter(([, u]) => Array.isArray(u) && u.length > 0);

  return (
    <div
      data-testid={`history-msg-${msg.id}`}
      style={{
        padding: '13px 16px',
        borderRadius: '10px',
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '26px',
              height: '26px',
              borderRadius: '50%',
              background: '#eff6ff',
              color: '#2563eb',
              fontSize: '12px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {(msg.authorName || 'P').charAt(0).toUpperCase()}
          </span>
          <strong style={{ color: '#0f172a', fontSize: '13.5px' }}>{msg.authorName}</strong>
          {msg.isModerator && (
            <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <ShieldCheck size={11} /> Moderador
            </span>
          )}
          {msg.authorPhone && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '999px',
                background: '#ecfdf5',
                color: '#059669',
                border: '1px solid #a7f3d0',
              }}
            >
              📱 {String(msg.authorPhone).replace(/\s+/g, '')}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {(isRecordedMode || msg.videoOffsetSeconds != null) && (
            <span
              data-testid={`history-video-offset-${msg.id}`}
              style={
                msg.videoOffsetSeconds != null
                  ? { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', fontWeight: 600, padding: '2px 8px', borderRadius: '999px', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe' }
                  : { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', fontWeight: 500, padding: '2px 8px', borderRadius: '999px', background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' }
              }
            >
              <Clock size={11} />{' '}
              {msg.videoOffsetSeconds != null
                ? `${formatVideoOffset(msg.videoOffsetSeconds)} (${msg.videoOffsetSeconds}s) do vídeo`
                : 'Sem minutagem'}
            </span>
          )}
          <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>{formatDateTime(msg.timestamp)}</span>
          {isRecordedMode && onReply && (
            <button
              type="button"
              onClick={() => onReply(msg)}
              data-testid={`btn-reply-moderator-${msg.id}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', fontWeight: 600, padding: '3px 9px', borderRadius: '6px', border: '1px solid #a7f3d0', background: '#ecfdf5', color: '#047857', cursor: 'pointer' }}
            >
              <Reply size={12} /> Responder
            </button>
          )}
          {isRecordedMode && onPromote && (
            <button
              type="button"
              onClick={() => onPromote(msg)}
              data-testid={`btn-promote-msg-${msg.id}`}
              style={{ fontSize: '11.5px', fontWeight: 600, padding: '3px 9px', borderRadius: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer' }}
            >
              + Usar no Roteiro
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(msg)}
              title="Excluir mensagem completa"
              data-testid={`btn-delete-history-msg-${msg.id}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '5px 7px', borderRadius: '6px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
      <p style={{ margin: '4px 0 0', color: '#334155', fontSize: '13.5px', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
        {msg.text}
      </p>
      {reactEntries.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
          {reactEntries.map(([emoji, users]) => (
            <span
              key={emoji}
              style={{
                fontSize: '12px',
                fontWeight: 600,
                padding: '2px 9px',
                borderRadius: '999px',
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                color: '#1d4ed8',
              }}
            >
              {emoji} {users.length}
            </span>
          ))}
        </div>
      )}
      {replies.length > 0 && (
        <div style={{ marginTop: '10px' }}>
          <button
            type="button"
            onClick={() => setRepliesModalOpen(true)}
            data-testid={`btn-view-replies-${msg.id}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 11px',
              borderRadius: '8px',
              border: '1px solid #c7d2fe',
              background: '#eef2ff',
              color: '#4338ca',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <MessageSquare size={13} />
            <span>
              Ver {replies.length === 1 ? 'resposta (1)' : `respostas (${replies.length})`}
            </span>
          </button>
        </div>
      )}

      <ChatHistoryRepliesModal
        isOpen={repliesModalOpen}
        parentMsg={msg}
        replies={replies}
        formatDateTime={formatDateTime}
        onClose={() => setRepliesModalOpen(false)}
      />
    </div>
  );
}
