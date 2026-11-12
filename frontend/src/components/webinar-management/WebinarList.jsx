import React, { useState } from 'react';
import { Search, Plus, Play, Edit3, Trash2, Clock, Users, ExternalLink } from 'lucide-react';

export default function WebinarList({
  webinars = [],
  onOpenLive,
  onEdit,
  onDeletePrompt,
  onCreateNew,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'draft'

  const filtered = webinars.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.slug.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || item.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getScheduleLabel = (type) => {
    switch (type) {
      case 'just_in_time':
        return 'Just-In-Time (a cada 15 min)';
      case 'instant':
        return 'Instantâneo (ao entrar)';
      case 'recurring':
        return 'Recorrente (fixo)';
      default:
        return 'Automático';
    }
  };

  return (
    <div className="webinar-list-wrapper" data-testid="webinar-list-component">
      {/* Barra de Filtros e Ação Principal */}
      <div className="webinar-list-toolbar">
        <div className="toolbar-left">
          <div className="search-input-wrapper">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Buscar webinar por título ou slug..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="webinar-search-input"
              data-testid="search-webinar-input"
            />
          </div>

          <div className="status-filter-pills">
            <button
              type="button"
              className={`pill-btn ${filterStatus === 'all' ? 'active' : ''}`}
              onClick={() => setFilterStatus('all')}
              data-testid="filter-all-btn"
            >
              Todos ({webinars.length})
            </button>
            <button
              type="button"
              className={`pill-btn ${filterStatus === 'active' ? 'active' : ''}`}
              onClick={() => setFilterStatus('active')}
              data-testid="filter-active-btn"
            >
              Ativos ({webinars.filter((w) => w.status === 'active').length})
            </button>
            <button
              type="button"
              className={`pill-btn ${filterStatus === 'draft' ? 'active' : ''}`}
              onClick={() => setFilterStatus('draft')}
              data-testid="filter-draft-btn"
            >
              Rascunhos ({webinars.filter((w) => w.status === 'draft').length})
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn-create-webinar"
          onClick={onCreateNew}
          data-testid="create-webinar-btn"
        >
          <Plus size={18} />
          <span>Novo Webinar</span>
        </button>
      </div>

      {/* Grid de Cards dos Webinars */}
      {filtered.length === 0 ? (
        <div className="webinar-empty-state" data-testid="webinar-empty-state">
          <p>Nenhum webinar encontrado com os filtros selecionados.</p>
          <button type="button" className="btn-create-webinar-inline" onClick={onCreateNew}>
            Cadastrar Primeiro Webinar
          </button>
        </div>
      ) : (
        <div className="webinars-grid" data-testid="webinars-grid">
          {filtered.map((item) => (
            <div key={item.id} className="webinar-card" data-testid={`webinar-card-${item.id}`}>
              <div className="webinar-card-header">
                <span
                  className={`status-badge ${
                    item.status === 'active' ? 'status-active-pill' : 'status-draft-pill'
                  }`}
                >
                  <span className="dot" />
                  {item.status === 'active' ? 'Ao Vivo / Ativo' : 'Rascunho'}
                </span>
                {(item.transmissionType === 'live_meeting' || item.transmissionType === 'google_meet') ? (
                  <span
                    className="transmission-type-pill meet-pill"
                    data-testid={`transmission-pill-${item.id}`}
                    style={{
                      background: 'rgba(59, 130, 246, 0.12)',
                      color: '#2563eb',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                      padding: '3px 9px',
                      borderRadius: '9999px',
                      fontSize: '11px',
                      fontWeight: '700',
                    }}
                  >
                    📞 LiveFlow Meet
                  </span>
                ) : (
                  <span className="schedule-type-badge">{getScheduleLabel(item.scheduleType)}</span>
                )}
              </div>

              <div className="webinar-card-body">
                <h3 className="card-title" title={item.title}>
                  {item.title}
                </h3>
                <div className="card-slug-line">
                  <span className="slug-prefix">Link da sala: </span>
                  <code className="slug-tag">/live?slug={item.slug}</code>
                </div>

                <div className="card-meta-row">
                  <div className="meta-item">
                    <Clock size={14} />
                    <span>{item.durationMinutes} min de live</span>
                  </div>
                  <div className="meta-item">
                    <Users size={14} />
                    <span>~{item.baseViewers} espectadores</span>
                  </div>
                </div>
              </div>

              <div className="webinar-card-footer">
                <div style={{ display: 'flex', gap: '8px', flex: 1 }}>
                  <a
                    href={`/live?slug=${item.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="card-action-btn btn-watch-live"
                    onClick={() => {
                      if (onOpenLive) {
                        onOpenLive(item);
                      }
                    }}
                    title="Abrir Sala de Transmissão em Nova Aba (Link Compartilhável)"
                    data-testid={`watch-live-btn-${item.id}`}
                    style={{ textDecoration: 'none' }}
                  >
                    <Play size={14} />
                    <span>Assistir Live</span>
                  </a>
                </div>

                <div className="secondary-actions">
                  <button
                    type="button"
                    className="card-icon-btn"
                    onClick={() => onEdit(item)}
                    title="Configurar Roteiro e Ofertas"
                    data-testid={`edit-webinar-btn-${item.id}`}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    type="button"
                    className="card-icon-btn btn-delete"
                    onClick={() => onDeletePrompt(item)}
                    title="Excluir Webinar"
                    data-testid={`delete-webinar-btn-${item.id}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
