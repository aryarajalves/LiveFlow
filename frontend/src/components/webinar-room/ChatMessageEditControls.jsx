import React, { useState, useEffect } from 'react';
import { Pencil, Trash2, Check, X } from 'lucide-react';

export function ChatMessageInlineEditor({ initialText, onSave, onCancel }) {
  const [draft, setDraft] = useState(initialText || '');

  useEffect(() => {
    setDraft(initialText || '');
  }, [initialText]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSave(cleaned);
  };

  return (
    <form
      onSubmit={handleSubmit}
      autoComplete="off"
      data-testid="chat-inline-edit-form"
      style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: '4px 0 6px' }}
    >
      <input
        type="text"
        name="chat_edit_message_text"
        autoComplete="off"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel();
        }}
        maxLength={280}
        autoFocus
        data-testid="input-edit-chat-message"
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '7px 10px',
          borderRadius: '7px',
          border: '1px solid rgba(129, 140, 248, 0.55)',
          background: '#0f172a',
          color: '#f8fafc',
          fontSize: '12.5px',
          outline: 'none',
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
        <button
          type="button"
          onClick={onCancel}
          data-testid="btn-cancel-edit-chat-msg"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 9px',
            borderRadius: '6px',
            border: '1px solid #334155',
            background: 'transparent',
            color: '#cbd5e1',
            fontSize: '11.5px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <X size={12} />
          <span>Cancelar</span>
        </button>
        <button
          type="submit"
          disabled={!draft.trim()}
          data-testid="btn-save-edit-chat-msg"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 10px',
            borderRadius: '6px',
            border: 'none',
            background: '#4f46e5',
            color: '#ffffff',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: draft.trim() ? 'pointer' : 'not-allowed',
          }}
        >
          <Check size={12} />
          <span>Salvar</span>
        </button>
      </div>
    </form>
  );
}

export function ChatMessageEditDeleteButtons({ msg, canEdit, canDelete, onStartEdit, onRequestDelete }) {
  if (!canEdit && !canDelete) return null;
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: 'auto' }}>
      {canEdit && (
        <button
          type="button"
          onClick={() => onStartEdit(msg)}
          title="Editar comentário"
          data-testid={`btn-edit-chat-${msg.id}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            fontSize: '11px',
            cursor: 'pointer',
            padding: '2px 5px',
            borderRadius: '5px',
          }}
        >
          <Pencil size={12} />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={() => onRequestDelete(msg)}
          title="Excluir comentário"
          data-testid={`btn-delete-chat-${msg.id}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            background: 'transparent',
            border: 'none',
            color: '#f87171',
            fontSize: '11px',
            cursor: 'pointer',
            padding: '2px 5px',
            borderRadius: '5px',
          }}
        >
          <Trash2 size={12} />
        </button>
      )}
    </div>
  );
}
