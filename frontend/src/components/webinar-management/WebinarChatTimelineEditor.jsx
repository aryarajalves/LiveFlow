import React, { useState } from 'react';
import { Plus, Trash2, Clock, ShieldCheck, User } from 'lucide-react';
import PaginationBar from './PaginationBar';

export default function WebinarChatTimelineEditor({ messages = [], onChange, pageSize = 10 }) {
  const [minInput, setMinInput] = useState('');
  const [secInput, setSecInput] = useState('');
  const [authorInput, setAuthorInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [isModerator, setIsModerator] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const formatOffset = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleAddMessage = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const minutes = parseInt(minInput, 10) || 0;
    const seconds = parseInt(secInput, 10) || 0;
    const totalOffset = minutes * 60 + seconds;

    if (!authorInput.trim() || !textInput.trim()) return;

    const newMessage = {
      id: `script-${Date.now()}`,
      offset: totalOffset,
      author: authorInput.trim(),
      text: textInput.trim(),
      isModerator,
    };

    const updated = [...messages, newMessage].sort((a, b) => a.offset - b.offset);
    onChange(updated);

    // Reset inputs
    setTextInput('');
    setMinInput('');
    setSecInput('');
    setIsModerator(false);
  };

  const handleDeleteMessage = (id) => {
    const updated = messages.filter((m) => m.id !== id);
    onChange(updated);
  };

  const totalPages = Math.max(1, Math.ceil(messages.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMessages = messages.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="chat-timeline-editor" data-testid="chat-timeline-editor">
      <div className="timeline-editor-header">
        <div>
          <h4>Roteiro do Chat Simulado</h4>
          <p className="section-helper-text">
            Programe comentários automáticos para surgirem na linha do tempo exata do vídeo.
          </p>
        </div>
        <span className="timeline-counter-badge">{messages.length} comentários programados</span>
      </div>

      {/* Box para Inserir Novo Comentário na Linha do Tempo (div em vez de form para não fechar modal) */}
      <div className="add-message-card" data-testid="add-chat-message-form">
        <div className="add-message-fields-row">
          <div className="time-inputs-group">
            <label className="input-label">
              <Clock size={13} /> Minuto : Segundo
            </label>
            <div className="time-fields-row">
              <input
                type="number"
                min="0"
                max="300"
                placeholder="00"
                value={minInput}
                onChange={(e) => setMinInput(e.target.value)}
                className="time-input"
                data-testid="chat-min-input"
              />
              <span className="time-colon">:</span>
              <input
                type="number"
                min="0"
                max="59"
                placeholder="00"
                value={secInput}
                onChange={(e) => setSecInput(e.target.value)}
                className="time-input"
                data-testid="chat-sec-input"
              />
            </div>
          </div>

          <div className="author-input-group">
            <label className="input-label">
              <User size={13} /> Nome do Autor
            </label>
            <input
              type="text"
              placeholder="Ex: João Silva ou Suporte"
              value={authorInput}
              onChange={(e) => setAuthorInput(e.target.value)}
              className="text-input"
              data-testid="chat-author-input"
            />
          </div>

          <div className="text-input-group">
            <label className="input-label">Mensagem do Chat</label>
            <input
              type="text"
              placeholder="Ex: 111 ouvindo perfeitamente de Curitiba!"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              className="text-input"
              data-testid="chat-text-input"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleAddMessage(e);
                }
              }}
            />
          </div>
        </div>

        <div className="add-message-actions-row">
          <div className="moderator-check-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={isModerator}
                onChange={(e) => setIsModerator(e.target.checked)}
                data-testid="chat-moderator-checkbox"
              />
              <span>Destaque de Moderador (Equipe/Suporte)</span>
            </label>
          </div>

          <button
            type="button"
            className="btn-add-message"
            onClick={handleAddMessage}
            data-testid="btn-add-script-message"
          >
            <Plus size={16} />
            <span>Adicionar Comentário</span>
          </button>
        </div>
      </div>

      {/* Lista de Mensagens Programadas */}
      <div className="timeline-messages-list" data-testid="timeline-messages-list">
        {messages.length === 0 ? (
          <div className="timeline-empty-hint">
            Nenhum comentário programado ainda. Adicione o primeiro comentário acima!
          </div>
        ) : (
          <>
            {paginatedMessages.map((msg) => (
              <div key={msg.id} className="timeline-message-row" data-testid={`timeline-item-${msg.id}`}>
                <div className="timeline-timestamp-pill">
                  <Clock size={12} />
                  <span>{formatOffset(msg.offset)}</span>
                </div>
                <div className="timeline-content">
                  <div className="timeline-author">
                    <span>{msg.author}</span>
                    {msg.isModerator && (
                      <span className="moderator-tag">
                        <ShieldCheck size={11} /> Suporte
                      </span>
                    )}
                  </div>
                  <p className="timeline-text">{msg.text}</p>
                </div>
                <button
                  type="button"
                  className="btn-delete-timeline-item"
                  onClick={() => handleDeleteMessage(msg.id)}
                  title="Excluir mensagem"
                  data-testid={`delete-script-message-${msg.id}`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={messages.length}
              onPrev={() => setCurrentPage((p) => Math.max(1, p - 1))}
              onNext={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              testIdPrefix="timeline-chat"
            />
          </>
        )}
      </div>
    </div>
  );
}
