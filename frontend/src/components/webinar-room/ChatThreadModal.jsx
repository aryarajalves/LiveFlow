import React, { useState } from 'react';
import { MessageSquare, Send, X, ShieldCheck, CornerDownRight, SmilePlus } from 'lucide-react';

export const REACTION_EMOJIS = ['👍', '❤️', '🔥', '👏', '😂'];

export function CompactReactionsBar({ msg, getReactionCount, onToggleReaction }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const activeEmojis = REACTION_EMOJIS.filter((emoji) => getReactionCount(msg, emoji) > 0);

  return (
    <div className="chat-reactions-compact-wrap">
      {activeEmojis.map((emoji) => {
        const count = getReactionCount(msg, emoji);
        return (
          <button
            key={emoji}
            type="button"
            className="chat-reaction-btn has-reactions"
            onClick={() => onToggleReaction(msg, emoji)}
            data-testid={`btn-active-react-${msg.id}-${emoji}`}
            title={`Reagir com ${emoji}`}
          >
            <span>{emoji}</span>
            <span className="reaction-count" data-testid={`reaction-count-${msg.id}-${emoji}`}>
              {count}
            </span>
          </button>
        );
      })}

      <div className="chat-reaction-picker-anchor">
        <button
          type="button"
          className={`chat-reaction-trigger-btn ${pickerOpen ? 'is-open' : ''}`}
          onClick={() => setPickerOpen((prev) => !prev)}
          data-testid={`btn-open-reaction-picker-${msg.id}`}
          title="Reagir à mensagem"
        >
          <SmilePlus size={13} />
        </button>

        {pickerOpen && (
          <div className="chat-reaction-popover" data-testid={`reaction-popover-${msg.id}`}>
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="chat-popover-emoji-btn"
                onClick={() => {
                  onToggleReaction(msg, emoji);
                  setPickerOpen(false);
                }}
                data-testid={`btn-react-${msg.id}-${emoji}`}
                title={`Reagir com ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChatThreadModal({
  parentMessage,
  replies = [],
  canAccessAdminChat = false,
  getReactionCount,
  onToggleReaction,
  onSendReply,
  onClose,
}) {
  const [replyText, setReplyText] = useState('');

  if (!parentMessage) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    onSendReply(replyText.trim(), parentMessage.id);
    setReplyText('');
  };

  return (
    <div
      className="chat-thread-modal-backdrop"
      data-testid="chat-thread-modal"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="chat-thread-modal-card" role="dialog" aria-modal="true">
        {/* Header com 1 único botão de fechar (Regra experiencia-usuario) */}
        <div className="chat-thread-modal-header">
          <div className="chat-thread-modal-title">
            <MessageSquare size={17} />
            <h3>
              Thread de Respostas ({replies.length})
            </h3>
          </div>
          <button
            type="button"
            className="chat-thread-close-btn"
            onClick={onClose}
            data-testid="btn-close-thread-modal"
            title="Fechar thread"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mensagem Principal no Topo */}
        <div className="chat-thread-original-box" data-testid="thread-original-message">
          <div className="chat-author-line">
            <span className="chat-author-name">{parentMessage.author}</span>
            {parentMessage.isModerator && (
              <span className="moderator-badge">
                <ShieldCheck size={11} /> Moderador
              </span>
            )}
            {parentMessage.isUser && <span className="user-self-badge">Você</span>}
            {parentMessage.shortTime && (
              <span className="chat-message-time" title={parentMessage.fullDateTime}>
                {parentMessage.shortTime}
              </span>
            )}
          </div>
          {canAccessAdminChat && !parentMessage.isUser && parentMessage.authorPhone && (
            <div className="chat-author-phone-line">
              <span className="chat-author-phone">📱 {String(parentMessage.authorPhone).replace(/\s+/g, '')}</span>
            </div>
          )}
          <p className="chat-message-text">{parentMessage.text}</p>
        </div>

        {/* Lista de Respostas da Thread */}
        <div className="chat-thread-modal-list" data-testid="thread-replies-list">
          {replies.length === 0 ? (
            <div className="chat-thread-empty">
              Nenhuma resposta ainda. Seja o primeiro a responder abaixo!
            </div>
          ) : (
            replies.map((reply) => (
              <div
                key={reply.id}
                className={`chat-thread-reply-card ${reply.isUser ? 'is-self' : ''}`}
                data-testid={`thread-reply-${reply.id}`}
              >
                <div className="chat-author-line">
                  <CornerDownRight size={12} className="thread-reply-icon" />
                  <span className="chat-author-name">{reply.author}</span>
                  {reply.isUser && <span className="user-self-badge">Você</span>}
                  {reply.shortTime && (
                    <span className="chat-message-time" title={reply.fullDateTime}>
                      {reply.shortTime}
                    </span>
                  )}
                </div>
                {canAccessAdminChat && !reply.isUser && reply.authorPhone && (
                  <div className="chat-author-phone-line">
                    <span className="chat-author-phone" data-testid={`chat-author-phone-${reply.id}`}>
                      📱 {String(reply.authorPhone).replace(/\s+/g, '')}
                    </span>
                  </div>
                )}
                <p className="chat-message-text">{reply.text}</p>
                <div className="chat-message-footer-row">
                  <CompactReactionsBar
                    msg={reply}
                    getReactionCount={getReactionCount}
                    onToggleReaction={onToggleReaction}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Campo para responder na thread */}
        <form onSubmit={handleSubmit} className="chat-thread-input-form" data-testid="thread-reply-form">
          <input
            type="text"
            className="chat-text-input"
            placeholder={`Responder a ${parentMessage.author}...`}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            maxLength={280}
            data-testid="thread-reply-input"
          />
          <button
            type="submit"
            className="chat-send-btn"
            disabled={!replyText.trim()}
            data-testid="thread-reply-send-btn"
            title="Enviar resposta"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
