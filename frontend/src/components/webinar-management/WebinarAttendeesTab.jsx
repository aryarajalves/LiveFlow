import React, { useState, useEffect, useMemo } from 'react';
import { Users, Search, Download, Phone, Mail, Calendar, ExternalLink, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import './webinar-attendees.css';

export default function WebinarAttendeesTab({ webinarId, webinarSlug, pageSize = 10 }) {
  const [attendees, setAttendees] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [serverTotalPages, setServerTotalPages] = useState(1);
  const [isServerPaginated, setIsServerPaginated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedHistory, setExpandedHistory] = useState({});

  const fetchAttendees = async (pageToLoad = currentPage, searchTerm = searchQuery) => {
    setLoading(true);
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    const identifier = webinarId || webinarSlug;

    let backendData = [];
    let serverPaginated = false;
    let totalCount = 0;
    let pagesCount = 1;

    if (identifier && token) {
      try {
        const params = new URLSearchParams({
          page: String(pageToLoad),
          limit: String(pageSize),
        });
        if (searchTerm && searchTerm.trim()) {
          params.set('search', searchTerm.trim());
        }
        const res = await fetch(`/api/v1/webinars/${identifier}/attendees?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const payload = await res.json();
          if (Array.isArray(payload)) {
            backendData = payload;
          } else if (payload && Array.isArray(payload.items)) {
            backendData = payload.items;
            serverPaginated = true;
            totalCount = Number(payload.total || 0);
            pagesCount = Math.max(1, Number(payload.total_pages || 1));
          }
        }
      } catch {
        // Fallback para cache local
      }
    }

    if (serverPaginated) {
      setIsServerPaginated(true);
      setAttendees(backendData);
      setTotalItems(totalCount);
      setServerTotalPages(pagesCount);
      setLoading(false);
      return;
    }

    // Carrega do cache local apenas quando não há paginação de servidor
    let localData = [];
    try {
      const localKey = `hotwebinar_attendees_${webinarSlug}`;
      localData = JSON.parse(localStorage.getItem(localKey) || '[]');
    } catch {
      localData = [];
    }

    const mergedMap = new Map();
    [...backendData, ...localData].forEach((item) => {
      const normEmail = (item.email || '').trim().toLowerCase();
      const normPhone = (item.phone || '').trim();
      const key = normEmail || normPhone || String(item.id);
      const itemDates = Array.isArray(item.access_history) && item.access_history.length > 0
        ? item.access_history
        : (item.created_at ? [item.created_at] : []);
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          ...item,
          access_count: item.access_count || itemDates.length || 1,
          access_history: itemDates,
        });
      } else {
        const existing = mergedMap.get(key);
        const combined = Array.from(new Set([...(existing.access_history || []), ...itemDates]));
        mergedMap.set(key, {
          ...existing,
          access_count: combined.length || existing.access_count,
          access_history: combined,
        });
      }
    });

    const list = Array.from(mergedMap.values());
    setIsServerPaginated(false);
    setAttendees(list);
    setTotalItems(list.length);
    setServerTotalPages(Math.max(1, Math.ceil(list.length / pageSize)));
    setLoading(false);
  };

  useEffect(() => {
    fetchAttendees(currentPage, searchQuery);
  }, [webinarId, webinarSlug, currentPage, searchQuery]);

  const filteredAttendees = useMemo(() => {
    if (isServerPaginated || !searchQuery.trim()) return attendees;
    const q = searchQuery.toLowerCase().trim();
    return attendees.filter(
      (a) =>
        (a.name && a.name.toLowerCase().includes(q)) ||
        (a.phone && a.phone.toLowerCase().includes(q)) ||
        (a.email && a.email.toLowerCase().includes(q)) ||
        (a.utm_source && a.utm_source.toLowerCase().includes(q))
    );
  }, [attendees, searchQuery, isServerPaginated]);

  const totalPages = isServerPaginated
    ? serverTotalPages
    : Math.max(1, Math.ceil(filteredAttendees.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAttendees = useMemo(
    () => (isServerPaginated ? filteredAttendees : filteredAttendees.slice((safePage - 1) * pageSize, safePage * pageSize)),
    [filteredAttendees, safePage, pageSize, isServerPaginated]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, webinarId, webinarSlug]);

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Recente';
    try {
      const raw = String(dateStr).trim();
      const hasTz = /Z$|[+-]\d{2}:?\d{2}$/i.test(raw);
      const isoUtc = !hasTz && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw)
        ? `${raw.replace(' ', 'T')}Z`
        : raw;
      const d = new Date(isoUtc);
      if (Number.isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const cleanPhoneForWa = (phoneStr) => {
    if (!phoneStr) return '';
    return phoneStr.replace(/\D/g, '');
  };

  const handleExportCsv = () => {
    if (attendees.length === 0) return;
    const headers = ['Nome', 'WhatsApp', 'Email', 'Acessos à Live', 'Origem (UTM)'];
    const rows = attendees.map((a) => {
      const hist = Array.isArray(a.access_history) && a.access_history.length > 0 ? a.access_history : [a.created_at];
      const formattedHist = hist.map((dt) => formatDate(dt)).join(' | ');
      return [
        `"${a.name || ''}"`,
        `"${a.phone || ''}"`,
        `"${a.email || ''}"`,
        `"${formattedHist}"`,
        `"${a.utm_source || 'Direto'}"`,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `leads-${webinarSlug || 'webinar'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="tab-pane-attendees" data-testid="pane-attendees">
      {/* Barra de Ferramentas / Header */}
      <div className="attendees-toolbar">
        <div className="attendees-stats-badge">
          <Users size={16} className="text-primary" />
          <span>
            Total de Inscritos: <strong>{isServerPaginated ? totalItems : attendees.length}</strong>
          </span>
        </div>

        <div className="attendees-actions-group">
          <div className="attendees-search-box">
            <Search size={14} className="search-icon" />
            <input
              type="text"
              placeholder="Buscar por nome, telefone ou e-mail..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="attendees-search-input"
              data-testid="input-search-attendees"
            />
          </div>

          <button
            type="button"
            className="btn-refresh-attendees"
            onClick={fetchAttendees}
            title="Atualizar lista"
            disabled={loading}
            data-testid="btn-refresh-attendees"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            className="btn-export-csv"
            onClick={handleExportCsv}
            disabled={attendees.length === 0}
            data-testid="btn-export-csv"
          >
            <Download size={14} />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Lista / Tabela de Inscritos */}
      {loading ? (
        <div className="attendees-loading" data-testid="attendees-loading">
          <RefreshCw size={24} className="animate-spin text-muted" />
          <p>Carregando dados dos inscritos...</p>
        </div>
      ) : filteredAttendees.length === 0 ? (
        <div className="attendees-empty-state" data-testid="attendees-empty-state">
          <Users size={40} className="empty-icon" />
          <h4>Nenhum lead inscrito no momento</h4>
          <p>
            Assim que os visitantes preencherem o formulário na página de inscrição da transmissão,
            os dados (Nome, WhatsApp e E-mail) aparecerão aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="attendees-table-wrapper" data-testid="attendees-table-wrapper">
          <table className="attendees-table" data-testid="attendees-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>WhatsApp</th>
                <th>E-mail</th>
                <th>Acessos à Live</th>
                <th>Origem</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAttendees.map((lead, idx) => (
                <tr key={lead.id || idx} data-testid={`attendee-row-${idx}`}>
                  <td>
                    <div className="attendee-name-cell">
                      <span className="attendee-avatar">
                        {(lead.name || 'U').charAt(0).toUpperCase()}
                      </span>
                      <span className="attendee-name-text">{lead.name || 'Sem nome'}</span>
                    </div>
                  </td>
                  <td>
                    <div className="attendee-phone-cell">
                      <Phone size={13} className="cell-icon" />
                      <span className="attendee-phone-text">{lead.phone || '-'}</span>
                      {lead.phone && (
                        <a
                          href={`https://wa.me/${cleanPhoneForWa(lead.phone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-open-wa"
                          title="Iniciar conversa no WhatsApp"
                          data-testid={`btn-wa-${idx}`}
                        >
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="attendee-email-cell">
                      <Mail size={13} className="cell-icon" />
                      <span>{lead.email || '-'}</span>
                    </div>
                  </td>
                  <td>
                    {(() => {
                      const history = Array.isArray(lead.access_history) && lead.access_history.length > 0
                        ? lead.access_history
                        : [lead.created_at];
                      const rowKey = lead.id || lead.email || lead.phone || idx;
                      const isExpanded = Boolean(expandedHistory[rowKey]);
                      const visibleDates = isExpanded ? history : history.slice(0, 3);
                      return (
                        <div className="attendee-date-cell" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                          {history.length > 1 && (
                            <span
                              data-testid={`attendee-access-count-${idx}`}
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: '#eef2ff',
                                color: '#4338ca',
                                border: '1px solid #c7d2fe',
                              }}
                            >
                              {history.length} acessos
                            </span>
                          )}
                          {visibleDates.map((dt, dIdx) => (
                            <div key={`${rowKey}-dt-${dIdx}`} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}>
                              <Calendar size={12} className="cell-icon" />
                              <span>{formatDate(dt)}</span>
                            </div>
                          ))}
                          {history.length > 3 && (
                            <button
                              type="button"
                              data-testid={`btn-toggle-history-${idx}`}
                              onClick={() => setExpandedHistory((prev) => ({ ...prev, [rowKey]: !isExpanded }))}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#4f46e5',
                                fontSize: '11.5px',
                                fontWeight: 600,
                                padding: 0,
                                cursor: 'pointer',
                              }}
                            >
                              {isExpanded ? 'Ocultar' : `Ver todos (${history.length})`}
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td>
                    <span className="utm-badge" title={lead.utm_source ? `UTM: ${lead.utm_source}` : 'Acesso Direto'}>
                      {lead.utm_source || 'Direto'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredAttendees.length > 0 && (
            <div
              className="attendees-pagination"
              data-testid="attendees-pagination"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderTop: '1px solid #e2e8f0',
                background: '#f8fafc',
                borderBottomLeftRadius: '10px',
                borderBottomRightRadius: '10px',
              }}
            >
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={safePage <= 1}
                data-testid="btn-attendees-prev-page"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: safePage <= 1 ? '#f1f5f9' : '#ffffff',
                  color: safePage <= 1 ? '#94a3b8' : '#334155',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                }}
              >
                <ChevronLeft size={14} />
                <span>Anterior</span>
              </button>

              <span
                data-testid="attendees-page-indicator"
                style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569' }}
              >
                Página {safePage} de {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={safePage >= totalPages}
                data-testid="btn-attendees-next-page"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: safePage >= totalPages ? '#f1f5f9' : '#ffffff',
                  color: safePage >= totalPages ? '#94a3b8' : '#334155',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                }}
              >
                <span>Próxima</span>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
