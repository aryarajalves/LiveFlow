import React, { useState, useEffect, useMemo } from 'react';
import { Users, Search, Download, Phone, Mail, Calendar, ExternalLink, RefreshCw } from 'lucide-react';
import './webinar-attendees.css';

export default function WebinarAttendeesTab({ webinarId, webinarSlug }) {
  const [attendees, setAttendees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchAttendees = async () => {
    setLoading(true);
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    const identifier = webinarId || webinarSlug;

    let backendData = [];
    if (identifier && token) {
      try {
        const res = await fetch(`/api/v1/webinars/${identifier}/attendees`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          backendData = await res.json();
        }
      } catch {
        // Fallback para cache local
      }
    }

    // Carrega do cache local
    let localData = [];
    try {
      const localKey = `hotwebinar_attendees_${webinarSlug}`;
      localData = JSON.parse(localStorage.getItem(localKey) || '[]');
    } catch {
      localData = [];
    }

    // Mescla dados sem duplicar por ID ou por telefone+email
    const mergedMap = new Map();
    [...backendData, ...localData].forEach((item) => {
      const key = item.id || `${item.phone}_${item.email}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, item);
      }
    });

    setAttendees(Array.from(mergedMap.values()));
    setLoading(false);
  };

  useEffect(() => {
    fetchAttendees();
  }, [webinarId, webinarSlug]);

  const filteredAttendees = useMemo(() => {
    if (!searchQuery.trim()) return attendees;
    const q = searchQuery.toLowerCase().trim();
    return attendees.filter(
      (a) =>
        (a.name && a.name.toLowerCase().includes(q)) ||
        (a.phone && a.phone.toLowerCase().includes(q)) ||
        (a.email && a.email.toLowerCase().includes(q)) ||
        (a.utm_source && a.utm_source.toLowerCase().includes(q))
    );
  }, [attendees, searchQuery]);

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Recente';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('pt-BR', {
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
    const headers = ['Nome', 'WhatsApp', 'Email', 'Data de Inscrição', 'Origem (UTM)'];
    const rows = attendees.map((a) => [
      `"${a.name || ''}"`,
      `"${a.phone || ''}"`,
      `"${a.email || ''}"`,
      `"${formatDate(a.created_at)}"`,
      `"${a.utm_source || 'Direto'}"`,
    ]);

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
            Total de Inscritos: <strong>{attendees.length}</strong>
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
                <th>Data da Inscrição</th>
                <th>Origem</th>
              </tr>
            </thead>
            <tbody>
              {filteredAttendees.map((lead, idx) => (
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
                    <div className="attendee-date-cell">
                      <Calendar size={13} className="cell-icon" />
                      <span>{formatDate(lead.created_at)}</span>
                    </div>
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
        </div>
      )}
    </div>
  );
}
