import React, { useState, useEffect, useCallback } from 'react';
import { MessageSquare, Lock, Download, Trash2, Calendar, RefreshCw } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import PaginationBar from './PaginationBar';
import ChatHistoryMessageCard from './ChatHistoryMessageCard';
import {
  ClearChatConfirmModal,
  PromoteToScriptConfirmModal,
  ModeratorReplyModal,
  DeleteChatMessageConfirmModal,
} from './ChatHistoryActionModals';

const formatBrasiliaDateTime = (ts) => {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
};

const toBrasiliaDateKey = (ts) => {
  if (!ts) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ts));
    return parts;
  } catch {
    return '';
  }
};

export default function WebinarChatHistoryTab({ webinarId, webinarSlug, pageSize = 15, isRecordedMode = false, onPromoteToScript }) {
  const { addToast } = useToast();
  const [history, setHistory] = useState({ general: [], admin: [] });
  const [paginatedData, setPaginatedData] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [channelTab, setChannelTab] = useState('general');
  const [dateFilter, setDateFilter] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [promoteTarget, setPromoteTarget] = useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingMsg, setDeletingMsg] = useState(false);

  const targetId = webinarId || webinarSlug;

  const fetchHistory = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const params = new URLSearchParams({
        channel: channelTab,
        page: String(currentPage),
        limit: String(pageSize),
      });
      if (dateFilter) params.set('date', dateFilter);

      const res = await fetch(`/api/v1/webinars/${targetId}/meet-chat?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Falha ao carregar histórico');
      const data = await res.json();
      if (data && Array.isArray(data.items)) {
        setPaginatedData({
          items: data.items,
          replies: Array.isArray(data.replies) ? data.replies : [],
          total: Number(data.total || 0),
          page: Number(data.page || currentPage),
          totalPages: Math.max(1, Number(data.total_pages || 1)),
        });
      } else {
        setPaginatedData(null);
        setHistory({
          general: Array.isArray(data?.general) ? data.general : [],
          admin: Array.isArray(data?.admin) ? data.admin : [],
        });
      }
    } catch {
      addToast('Erro ao carregar o histórico do chat.', 'error');
    } finally {
      setLoading(false);
    }
  }, [targetId, channelTab, currentPage, pageSize, dateFilter, addToast]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    setCurrentPage(1);
  }, [channelTab, dateFilter, webinarId, webinarSlug]);

  const rawList = channelTab === 'admin' ? history.admin : history.general;
  const filteredList = paginatedData
    ? [...paginatedData.items, ...paginatedData.replies]
    : (dateFilter ? rawList.filter((m) => toBrasiliaDateKey(m.timestamp) === dateFilter) : rawList);

  const rootMessages = paginatedData ? paginatedData.items : filteredList.filter((m) => !m.parentId);
  const repliesByParent = (paginatedData ? paginatedData.replies : filteredList).reduce((acc, m) => {
    if (m.parentId) {
      acc[m.parentId] = acc[m.parentId] || [];
      acc[m.parentId].push(m);
    }
    return acc;
  }, {});

  const handleExport = (format) => {
    if (filteredList.length === 0) {
      addToast('Não há mensagens para exportar neste filtro.', 'info');
      return;
    }
    let content = '';
    if (format === 'csv') {
      const header = 'Canal,Data_Hora_Brasilia,Autor,WhatsApp,Mensagem,Thread_Pai\n';
      const rows = filteredList.map((m) => {
        const dt = formatBrasiliaDateTime(m.timestamp);
        const safeText = `"${String(m.text || '').replace(/"/g, '""')}"`;
        const safeAuthor = `"${String(m.authorName || '').replace(/"/g, '""')}"`;
        return `${channelTab},${dt},${safeAuthor},"${String(m.authorPhone || '').replace(/\s+/g, '')}",${safeText},"${m.parentId || ''}"`;
      });
      content = header + rows.join('\n');
    } else {
      content = filteredList
        .map((m) => {
          const dt = formatBrasiliaDateTime(m.timestamp);
          const phone = m.authorPhone ? ` (${String(m.authorPhone).replace(/\s+/g, '')})` : '';
          const prefix = m.parentId ? '  ↳ [Resposta] ' : '';
          return `${prefix}[${dt}] ${m.authorName}${phone}: ${m.text}`;
        })
        .join('\n');
    }
    const blob = new Blob([content], { type: format === 'csv' ? 'text/csv;charset=utf-8;' : 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-chat-${webinarSlug || targetId}-${channelTab}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
    addToast(`Histórico exportado em .${format.toUpperCase()}!`, 'success');
  };

  const handleConfirmClear = async () => {
    if (!targetId) return;
    setClearing(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch(`/api/v1/webinars/${targetId}/meet-chat`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Falha ao limpar histórico');
      setHistory({ general: [], admin: [] });
      setConfirmClearOpen(false);
      addToast('Histórico do chat limpo com sucesso.', 'success');
    } catch {
      addToast('Não foi possível limpar o histórico do chat.', 'error');
    } finally {
      setClearing(false);
    }
  };

  if (!targetId) {
    return (
      <div style={{ padding: '32px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
        Salve a reunião primeiro para visualizar o histórico do chat.
      </div>
    );
  }

  const handleSendModeratorReply = async ({ authorName, text, parentUid, videoOffsetSeconds, saveToScript }) => {
    if (!targetId) return;
    setSubmittingReply(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch(`/api/v1/webinars/${targetId}/moderator-reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          author_name: authorName,
          text,
          parent_uid: parentUid,
          video_offset_seconds: videoOffsetSeconds,
          save_to_script: saveToScript,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Erro ao enviar resposta');
      if (saveToScript && onPromoteToScript) {
        onPromoteToScript({ authorName, text, videoOffsetSeconds, isModerator: true });
      }
      addToast('Resposta enviada ao vivo para a transmissão!', 'success');
      setReplyTarget(null);
      fetchHistory();
    } catch (err) {
      addToast(err.message || 'Não foi possível enviar a resposta.', 'error');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleConfirmDeleteMessage = async (msg) => {
    if (!targetId || !msg?.id) return;
    setDeletingMsg(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch(`/api/v1/webinars/${targetId}/meet-chat/${encodeURIComponent(msg.id)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Falha ao excluir mensagem.');
      addToast('Mensagem excluída com sucesso.', 'success');
      setDeleteTarget(null);
      fetchHistory();
    } catch (err) {
      addToast(err.message || 'Não foi possível excluir a mensagem.', 'error');
    } finally {
      setDeletingMsg(false);
    }
  };

  return (
    <div data-testid="pane-chat-history" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Barra de Ferramentas no mesmo padrão de Inscritos / Leads (#f8fafc, borda #e2e8f0) */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          background: '#f8fafc',
          padding: '12px 16px',
          borderRadius: '10px',
          border: '1px solid #e2e8f0',
        }}
      >
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            data-testid="btn-history-tab-general"
            onClick={() => setChannelTab('general')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600,
              border: channelTab === 'general' ? '1px solid #2563eb' : '1px solid #cbd5e1',
              background: channelTab === 'general' ? '#2563eb' : '#ffffff',
              color: channelTab === 'general' ? '#ffffff' : '#475569',
              boxShadow: channelTab === 'general' ? '0 2px 6px rgba(37, 99, 235, 0.22)' : 'none',
            }}
          >
            <MessageSquare size={14} />
            <span>Chat Geral ({paginatedData && channelTab === 'general' ? paginatedData.total : history.general.length})</span>
          </button>
          {!isRecordedMode && (
            <button
              type="button"
              data-testid="btn-history-tab-admin"
            onClick={() => setChannelTab('admin')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600,
              border: channelTab === 'admin' ? '1px solid #4f46e5' : '1px solid #cbd5e1',
              background: channelTab === 'admin' ? '#4f46e5' : '#ffffff',
              color: channelTab === 'admin' ? '#ffffff' : '#475569',
              boxShadow: channelTab === 'admin' ? '0 2px 6px rgba(79, 70, 229, 0.22)' : 'none',
            }}
          >
            <Lock size={14} />
            <span>Chat Admins ({paginatedData && channelTab === 'admin' ? paginatedData.total : history.admin.length})</span>
          </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '6px 10px',
            }}
          >
            <Calendar size={14} color="#64748b" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              data-testid="input-history-date-filter"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#1e293b',
                fontSize: '12.5px',
                fontWeight: 500,
                outline: 'none',
              }}
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '13px', fontWeight: 700 }}
              >
                ×
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading}
            title="Atualizar histórico"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#64748b', cursor: 'pointer' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => handleExport('txt')}
            data-testid="btn-export-chat-txt"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            <Download size={13} color="#2563eb" /> .TXT
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            data-testid="btn-export-chat-csv"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #1d4ed8', background: '#2563eb', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            <Download size={13} /> .CSV
          </button>
          {(history.general.length > 0 || history.admin.length > 0) && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              data-testid="btn-open-clear-chat-history"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Trash2 size={13} /> Limpar
            </button>
          )}
        </div>
      </div>

      {/* Lista de Mensagens */}
      {loading ? (
        <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
          Carregando histórico do chat...
        </div>
      ) : rootMessages.length === 0 ? (
        <div
          data-testid="chat-history-empty"
          style={{
            padding: '44px 24px',
            textAlign: 'center',
            color: '#64748b',
            background: '#ffffff',
            borderRadius: '10px',
            border: '1px dashed #cbd5e1',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <MessageSquare size={34} color="#94a3b8" />
          <strong style={{ color: '#334155', fontSize: '14.5px' }}>
            Nenhuma mensagem registrada neste canal{dateFilter ? ' para a data selecionada' : ''}
          </strong>
          <span style={{ fontSize: '13px', color: '#64748b', maxWidth: '420px' }}>
            Todas as mensagens, respostas de thread e reações enviadas durante a reunião ao vivo ficam salvas aqui automaticamente.
          </span>
        </div>
      ) : (
        <>
          <div data-testid="chat-history-scroll-list" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '340px', overflowY: 'auto', paddingRight: '4px' }}>
            {rootMessages.map((msg) => (
              <ChatHistoryMessageCard
                key={msg.id}
                msg={msg}
                replies={repliesByParent[msg.id] || []}
                isRecordedMode={isRecordedMode}
                onReply={setReplyTarget}
                onPromote={onPromoteToScript ? setPromoteTarget : null}
                onDelete={setDeleteTarget}
                formatDateTime={formatBrasiliaDateTime}
              />
            ))}
          </div>
          <PaginationBar
            page={paginatedData ? paginatedData.page : 1}
            totalPages={paginatedData ? paginatedData.totalPages : 1}
            totalItems={paginatedData ? paginatedData.total : rootMessages.length}
            onPrev={() => setCurrentPage((p) => Math.max(1, p - 1))}
            onNext={() => setCurrentPage((p) => Math.min(paginatedData ? paginatedData.totalPages : 1, p + 1))}
            testIdPrefix="chat-history"
          />
        </>
      )}

      <ClearChatConfirmModal
        isOpen={confirmClearOpen}
        clearing={clearing}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={handleConfirmClear}
      />
      <PromoteToScriptConfirmModal
        isOpen={Boolean(promoteTarget)}
        message={promoteTarget}
        onCancel={() => setPromoteTarget(null)}
        onConfirm={(msg) => {
          if (onPromoteToScript) onPromoteToScript(msg);
          addToast('Comentário adicionado ao Roteiro do Chat!', 'success');
          setPromoteTarget(null);
        }}
      />
      <ModeratorReplyModal
        isOpen={Boolean(replyTarget)}
        targetMessage={replyTarget}
        submitting={submittingReply}
        onCancel={() => setReplyTarget(null)}
        onSubmit={handleSendModeratorReply}
      />
      <DeleteChatMessageConfirmModal
        isOpen={Boolean(deleteTarget)}
        message={deleteTarget}
        deleting={deletingMsg}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteMessage}
      />
    </div>
  );
}
