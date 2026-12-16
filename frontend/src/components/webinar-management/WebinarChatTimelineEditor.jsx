import React, { useState } from 'react';
import { Plus, Trash2, Clock, ShieldCheck, User, Sparkles, Info, Pencil, Check, X } from 'lucide-react';
import PaginationBar from './PaginationBar';
import AiChatScriptModal from './AiChatScriptModal';
import BulkDeleteCommentsModal from './BulkDeleteCommentsModal';
import { getCountryFlag } from './AiAudienceCountriesSection';

export default function WebinarChatTimelineEditor({
  messages = [],
  onChange,
  pageSize = 10,
  webinarId = null,
  videoTranscript = [],
}) {
  const [minInput, setMinInput] = useState('');
  const [secInput, setSecInput] = useState('');
  const [authorInput, setAuthorInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [isModerator, setIsModerator] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editMin, setEditMin] = useState('0');
  const [editSec, setEditSec] = useState('0');
  const [editAuthor, setEditAuthor] = useState('');
  const [editText, setEditText] = useState('');
  const [editModerator, setEditModerator] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [countryFilter, setCountryFilter] = useState('all');
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const hasTranscript = Array.isArray(videoTranscript) && videoTranscript.length > 0;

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
    setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
    if (editingId === id) setEditingId(null);
  };

  const countryCounts = messages.reduce((acc, m) => {
    const key = (m.country || '').trim() || '__none__';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const countryOptions = Object.keys(countryCounts).filter((k) => k !== '__none__').sort();
  const filteredMessages = countryFilter === 'all'
    ? messages
    : countryFilter === '__none__'
      ? messages.filter((m) => !(m.country || '').trim())
      : messages.filter((m) => (m.country || '').trim() === countryFilter);

  const allSelected = filteredMessages.length > 0 && filteredMessages.every((m) => selectedIds.includes(m.id));
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredMessages.some((m) => m.id === id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredMessages.map((m) => m.id)])));
    }
  };
  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const handleConfirmBulkDelete = () => {
    const selectedSet = new Set(selectedIds);
    const updated = messages.filter((m) => !selectedSet.has(m.id));
    onChange(updated);
    setSelectedIds([]);
    setBulkDeleteConfirmOpen(false);
    setCurrentPage(1);
    if (editingId && selectedSet.has(editingId)) setEditingId(null);
  };

  const handleStartEdit = (msg) => {
    const totalSec = Math.max(0, Number(msg.offset || 0));
    setEditingId(msg.id);
    setEditMin(String(Math.floor(totalSec / 60)));
    setEditSec(String(totalSec % 60));
    setEditAuthor(msg.author || '');
    setEditText(msg.text || '');
    setEditModerator(Boolean(msg.isModerator));
  };

  const handleSaveEdit = () => {
    if (!editText.trim()) return;
    const m = Math.max(0, parseInt(editMin, 10) || 0);
    const s = Math.max(0, Math.min(59, parseInt(editSec, 10) || 0));
    const newOffset = m * 60 + s;
    const updated = messages
      .map((item) =>
        item.id === editingId
          ? {
              ...item,
              offset: newOffset,
              offsetSeconds: newOffset,
              author: editAuthor.trim() || 'Participante Anônimo',
              text: editText.trim(),
              isModerator: editModerator,
            }
          : item
      )
      .sort((a, b) => a.offset - b.offset);
    onChange(updated);
    setEditingId(null);
  };

  const totalPages = Math.max(1, Math.ceil(filteredMessages.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMessages = filteredMessages.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="chat-timeline-editor" data-testid="chat-timeline-editor">
      <div className="timeline-editor-header">
        <div>
          <h4>Roteiro do Chat Simulado</h4>
          <p className="section-helper-text">
            Programe comentários automáticos para surgirem na linha do tempo exata do vídeo.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span className="timeline-counter-badge">{messages.length} comentários programados</span>
          {hasTranscript ? (
            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              data-testid="btn-open-ai-chat-script"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4f46e5', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Sparkles size={14} />
              <span>Gerar Roteiro com IA</span>
            </button>
          ) : (
            <span
              data-testid="ai-script-requires-transcript-hint"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #fde68a', background: '#fffbeb', color: '#b45309', fontSize: '12px', fontWeight: 500 }}
            >
              <Info size={14} />
              <span>Transcreva o vídeo na aba Dados Gerais para liberar o roteiro com IA</span>
            </span>
          )}
        </div>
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
            <div
              data-testid="bulk-selection-bar"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '8px 12px',
                marginBottom: '8px',
                borderRadius: '10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
              }}
            >
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  data-testid="checkbox-select-all-comments"
                />
                <span>Selecionar todos ({filteredMessages.length})</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <select
                  value={countryFilter}
                  onChange={(e) => { setCountryFilter(e.target.value); setCurrentPage(1); }}
                  aria-label="Filtrar comentários por país"
                  data-testid="select-chat-script-country-filter"
                  style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                >
                  <option value="all">🌍 Todos os países ({messages.length})</option>
                  {countryOptions.map((c) => (
                    <option key={c} value={c}>{getCountryFlag(c)} {c} ({countryCounts[c]})</option>
                  ))}
                  {countryCounts.__none__ > 0 && countryOptions.length > 0 && (
                    <option value="__none__">Sem país ({countryCounts.__none__})</option>
                  )}
                </select>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBulkDeleteConfirmOpen(true)}
                    data-testid="btn-bulk-delete-comments"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#ffffff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    <Trash2 size={13} />
                    <span>Excluir Selecionados ({selectedIds.length})</span>
                  </button>
                )}
              </div>
            </div>
            {paginatedMessages.map((msg) => (
              <div key={msg.id} className="timeline-message-row" data-testid={`timeline-item-${msg.id}`}>
                {editingId === msg.id ? (
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }} data-testid={`edit-form-${msg.id}`}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <input
                          type="number"
                          min="0"
                          max="300"
                          value={editMin}
                          onChange={(e) => setEditMin(e.target.value)}
                          className="time-input"
                          style={{ width: '58px' }}
                          data-testid="edit-msg-min"
                        />
                        <span>:</span>
                        <input
                          type="number"
                          min="0"
                          max="59"
                          value={editSec}
                          onChange={(e) => setEditSec(e.target.value)}
                          className="time-input"
                          style={{ width: '58px' }}
                          data-testid="edit-msg-sec"
                        />
                      </div>
                      <input
                        type="text"
                        value={editAuthor}
                        onChange={(e) => setEditAuthor(e.target.value)}
                        placeholder="Autor"
                        className="text-input"
                        style={{ flex: '1 1 150px' }}
                        data-testid="edit-msg-author"
                      />
                      <label className="checkbox-label" style={{ fontSize: '12px' }}>
                        <input
                          type="checkbox"
                          checked={editModerator}
                          onChange={(e) => setEditModerator(e.target.checked)}
                          data-testid="edit-msg-moderator"
                        />
                        <span>Suporte</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      placeholder="Mensagem do comentário"
                      className="text-input"
                      data-testid="edit-msg-text"
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        data-testid="btn-cancel-edit-msg"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        <X size={13} /> Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        data-testid="btn-save-edit-msg"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        <Check size={13} /> Salvar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(msg.id)}
                      onChange={() => toggleSelectOne(msg.id)}
                      aria-label={`Selecionar comentário de ${msg.author}`}
                      data-testid={`select-comment-checkbox-${msg.id}`}
                      style={{ cursor: 'pointer', flexShrink: 0 }}
                    />
                    <div className="timeline-timestamp-pill">
                      <Clock size={12} />
                      <span>{formatOffset(msg.offset)}</span>
                    </div>
                    <div className="timeline-content">
                      <div className="timeline-author">
                        <span>{msg.author}</span>
                        {msg.country && (
                          <span data-testid={`comment-country-badge-${msg.id}`} style={{ fontSize: '11px', fontWeight: 600, padding: '1px 7px', borderRadius: '999px', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe' }}>
                            {getCountryFlag(msg.country)} {msg.country}
                          </span>
                        )}
                        {msg.isModerator && (
                          <span className="moderator-tag">
                            <ShieldCheck size={11} /> Suporte
                          </span>
                        )}
                      </div>
                      <p className="timeline-text">{msg.text}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        className="btn-delete-timeline-item"
                        onClick={() => handleStartEdit(msg)}
                        title="Editar comentário"
                        data-testid={`edit-script-message-${msg.id}`}
                      >
                        <Pencil size={15} />
                      </button>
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
                  </>
                )}
              </div>
            ))}
            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredMessages.length}
              onPrev={() => setCurrentPage((p) => Math.max(1, p - 1))}
              onNext={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              testIdPrefix="timeline-chat"
            />
          </>
        )}
      </div>
      <AiChatScriptModal
        isOpen={aiModalOpen}
        webinarId={webinarId}
        videoTranscript={videoTranscript}
        onApplyMessages={(generated, mode) => {
          const next = mode === 'replace' ? [...generated] : [...messages, ...generated];
          onChange(next.sort((a, b) => a.offset - b.offset));
          setCurrentPage(1);
          setSelectedIds([]);
        }}
        onClose={() => setAiModalOpen(false)}
      />
      <BulkDeleteCommentsModal
        isOpen={bulkDeleteConfirmOpen}
        count={selectedIds.length}
        onCancel={() => setBulkDeleteConfirmOpen(false)}
        onConfirm={handleConfirmBulkDelete}
      />
    </div>
  );
}
