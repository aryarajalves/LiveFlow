import React, { useState, useEffect, useCallback } from 'react';
import { Video, Download, Cloud, Clock, Calendar, Edit3, Check, X, ChevronLeft, ChevronRight, Trash2, Loader2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import useRecordingsWebSocket from './useRecordingsWebSocket';

const formatBrasiliaDate = (isoStr) => {
  try {
    return new Date(isoStr).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).replace(',', ' às');
  } catch {
    return '';
  }
};

export const formatRecordingDuration = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function WebinarRecordingsTab({ webinarId, webinarSlug, pageSize = 20 }) {
  const { addToast } = useToast();
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [detectedDurations, setDetectedDurations] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const [recordingToDelete, setRecordingToDelete] = useState(null);
  const [deletingRecording, setDeletingRecording] = useState(false);

  const targetId = webinarId || webinarSlug;

  const handleRealtimeSaved = useCallback((rec) => {
    setRecordings((prev) => [rec, ...prev.filter((item) => item.id !== rec.id)]);
    setCurrentPage(1);
    addToast(`Nova gravação recebida: "${rec.title || 'Gravação da Reunião'}"`, 'success');
  }, [addToast]);

  const handleRealtimeRenamed = useCallback((rec) => {
    setRecordings((prev) => prev.map((item) => (item.id === rec.id ? { ...item, title: rec.title } : item)));
  }, []);

  const handleRealtimeDeleted = useCallback((recId) => {
    setRecordings((prev) => prev.filter((item) => item.id !== recId));
  }, []);

  const { wsConnected, uploadingRecording } = useRecordingsWebSocket({
    targetId,
    onRecordingSaved: handleRealtimeSaved,
    onRecordingRenamed: handleRealtimeRenamed,
    onRecordingDeleted: handleRealtimeDeleted,
  });

  useEffect(() => {
    let isMounted = true;
    const loadRecordings = async () => {
      setLoading(true);
      let localList = [];
      try {
        if (webinarSlug) {
          localList = JSON.parse(localStorage.getItem(`hotwebinar_recordings_${webinarSlug}`) || '[]');
        }
      } catch {}

      let apiList = [];
      if (targetId) {
        try {
          const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
          const res = await fetch(`/api/v1/webinars/${targetId}/recordings`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (res.ok) apiList = await res.json();
        } catch {}
      }

      if (!isMounted) return;
      const seen = new Set();
      const merged = [...apiList, ...localList].filter((item) => {
        if (!item || !item.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
      setRecordings(merged);
      setCurrentPage(1);
      setLoading(false);
    };

    loadRecordings();
    return () => { isMounted = false; };
  }, [targetId, webinarSlug]);

  const totalPages = Math.max(1, Math.ceil(recordings.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedRecordings = recordings.slice(startIndex, startIndex + pageSize);
  const showingStart = startIndex + 1;
  const showingEnd = Math.min(startIndex + pageSize, recordings.length);

  const handleStartRename = (rec) => {
    setEditingId(rec.id);
    setEditingTitle(rec.title || 'Gravação da Reunião');
  };

  const handleSaveRename = async (recId) => {
    const cleanTitle = editingTitle.trim();
    if (!cleanTitle) {
      addToast('Informe um nome válido para a gravação.', 'error');
      return;
    }
    setSavingRename(true);
    try {
      if (targetId) {
        const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
        await fetch(`/api/v1/webinars/${targetId}/recordings/${recId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ title: cleanTitle }),
        });
      }
      setRecordings((prev) => prev.map((r) => (r.id === recId ? { ...r, title: cleanTitle } : r)));
      try {
        if (webinarSlug) {
          const key = `hotwebinar_recordings_${webinarSlug}`;
          const localList = JSON.parse(localStorage.getItem(key) || '[]');
          localStorage.setItem(key, JSON.stringify(localList.map((r) => (r.id === recId ? { ...r, title: cleanTitle } : r))));
        }
      } catch {}
      setEditingId(null);
      addToast('Nome da gravação atualizado!', 'success');
    } catch {
      addToast('Não foi possível renomear a gravação.', 'error');
    } finally {
      setSavingRename(false);
    }
  };

  const handleConfirmDeleteRecording = async () => {
    if (!recordingToDelete) return;
    const recId = recordingToDelete.id;
    const hadS3Key = Boolean(recordingToDelete.s3_key);
    setDeletingRecording(true);
    try {
      let b2Deleted = false;
      if (targetId) {
        const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
        const res = await fetch(`/api/v1/webinars/${targetId}/recordings/${recId}`, {
          method: 'DELETE',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({}));
          addToast(errPayload.detail || 'Não foi possível excluir a gravação.', 'error');
          return;
        }
        const payload = await res.json().catch(() => ({}));
        b2Deleted = Boolean(payload?.b2_deleted);
      }

      setRecordings((prev) => prev.filter((r) => r.id !== recId));
      try {
        if (webinarSlug) {
          const key = `hotwebinar_recordings_${webinarSlug}`;
          const localList = JSON.parse(localStorage.getItem(key) || '[]');
          localStorage.setItem(key, JSON.stringify(localList.filter((r) => r.id !== recId)));
        }
      } catch {}

      setRecordingToDelete(null);
      addToast(
        b2Deleted || hadS3Key
          ? 'Gravação excluída do sistema e do Backblaze B2!'
          : 'Gravação excluída com sucesso!',
        'success'
      );
    } catch {
      addToast('Erro de conexão ao excluir a gravação.', 'error');
    } finally {
      setDeletingRecording(false);
    }
  };

  return (
    <div className="tab-pane-recordings" data-testid="pane-recordings" style={{ padding: '4px 0' }}>
      <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px' }}>
            Gravações da Reunião (Backblaze B2)
          </h3>
          <p style={{ fontSize: '12.5px', color: '#64748b', margin: 0 }}>
            Visualize, renomeie e baixe as gravações realizadas nesta sala do LiveFlow Meet.
          </p>
        </div>
        {wsConnected && (
          <span
            data-testid="recordings-ws-status"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '999px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: '11.5px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
            Tempo real conectado
          </span>
        )}
      </div>

      {uploadingRecording && (
        <div
          data-testid="recordings-realtime-uploading"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 14px',
            marginBottom: '14px',
            borderRadius: '10px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            color: '#1e40af',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          <Loader2 size={16} className="spin" style={{ flexShrink: 0 }} />
          <span>
            Recebendo nova gravação <strong>"{uploadingRecording.title}"</strong> ({uploadingRecording.recorded_by})
            {typeof uploadingRecording.progress_percent === 'number'
              ? ` — ${uploadingRecording.progress_percent}% enviado (faltam ${Math.max(0, 100 - uploadingRecording.progress_percent)}%)`
              : ' — aparecerá aqui automaticamente ao concluir o envio.'}
            {uploadingRecording.total_parts > 1 ? ` · Parte ${uploadingRecording.current_part}/${uploadingRecording.total_parts}` : ''}
          </span>
        </div>
      )}

      {loading ? (
        <div style={{ padding: '28px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
          Carregando gravações...
        </div>
      ) : recordings.length === 0 ? (
        <div
          data-testid="recordings-empty-state"
          style={{ padding: '36px 20px', textAlign: 'center', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '12px', color: '#64748b' }}
        >
          <Video size={28} style={{ color: '#94a3b8', marginBottom: '8px' }} />
          <p style={{ margin: 0, fontSize: '13.5px', fontWeight: 600, color: '#334155' }}>
            Nenhuma gravação registrada nesta reunião ainda.
          </p>
          <span style={{ fontSize: '12px' }}>
            Inicie uma gravação dentro da sala do LiveFlow Meet para armazená-la automaticamente no Backblaze B2.
          </span>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} data-testid="recordings-list">
            {paginatedRecordings.map((rec) => {
              const durationVal = rec.duration_seconds > 0 ? rec.duration_seconds : (detectedDurations[rec.id] || 0);
              const isEditingRow = editingId === rec.id;
              return (
                <div
                  key={rec.id}
                  data-testid={`recording-item-${rec.id}`}
                  style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ flex: 1, minWidth: '220px' }}>
                      {isEditingRow ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            data-testid={`input-rename-recording-${rec.id}`}
                            maxLength={120}
                            style={{ padding: '5px 10px', borderRadius: '7px', border: '1px solid #2563eb', fontSize: '13px', color: '#0f172a', minWidth: '210px', outline: 'none' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(rec.id)}
                            disabled={savingRename}
                            data-testid={`btn-save-rename-${rec.id}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '7px', border: 'none', background: '#10b981', color: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            <Check size={13} /> Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            data-testid={`btn-cancel-rename-${rec.id}`}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', background: '#fff', color: '#475569', fontSize: '12px', cursor: 'pointer' }}
                          >
                            <X size={13} /> Cancelar
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>
                            {rec.title || 'Gravação da Reunião'}
                          </strong>
                          <button
                            type="button"
                            onClick={() => handleStartRename(rec)}
                            data-testid={`btn-rename-recording-${rec.id}`}
                            title="Renomear gravação"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            <Edit3 size={11} /> Renomear
                          </button>
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11.5px', color: '#64748b', marginTop: '5px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Calendar size={12} /> {formatBrasiliaDate(rec.created_at)}
                        </span>
                        <span data-testid={`recording-duration-${rec.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600, color: '#334155' }}>
                          <Clock size={12} /> {formatRecordingDuration(durationVal)}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#059669', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '1px 7px', borderRadius: '999px', fontWeight: 600 }}>
                          <Cloud size={11} /> {rec.storage === 'backblaze_b2' ? 'Backblaze B2' : 'Armazenada'}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {rec.video_url && (
                        <a
                          href={rec.video_url}
                          download={`${(rec.title || `gravacao-${webinarSlug || 'meet'}`).replace(/[^a-z0-9-_]/gi, '_')}.webm`}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`download-rec-btn-${rec.id}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', background: '#4f46e5', color: '#ffffff', borderRadius: '8px', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
                        >
                          <Download size={13} />
                          <span>Baixar Gravação</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setRecordingToDelete(rec)}
                        data-testid={`btn-delete-recording-${rec.id}`}
                        title="Excluir gravação do sistema e do Backblaze B2"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 12px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        <Trash2 size={13} />
                        <span>Excluir</span>
                      </button>
                    </div>
                  </div>

                  {rec.video_url && (
                    <video
                      src={rec.video_url}
                      controls
                      data-testid={`video-player-${rec.id}`}
                      onLoadedMetadata={(e) => {
                        const dur = e.currentTarget.duration;
                        if (Number.isFinite(dur) && dur > 0) {
                          setDetectedDurations((prev) => ({ ...prev, [rec.id]: Math.round(dur) }));
                        }
                      }}
                      style={{ width: '100%', maxHeight: '240px', borderRadius: '8px', background: '#0f172a' }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div
            data-testid="recordings-pagination"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginTop: '14px', padding: '10px 14px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}
          >
            <span data-testid="recordings-pagination-summary" style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569' }}>
              Mostrando {showingStart}–{showingEnd} de {recordings.length}{' '}
              {recordings.length === 1 ? 'gravação' : 'gravações'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                data-testid="btn-recordings-prev-page"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: safePage <= 1 ? '#f1f5f9' : '#ffffff', color: safePage <= 1 ? '#94a3b8' : '#334155', fontSize: '12.5px', fontWeight: 600, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}
              >
                <ChevronLeft size={14} /> Anterior
              </button>
              <span data-testid="recordings-page-indicator" style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569' }}>
                Página {safePage} de {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                data-testid="btn-recordings-next-page"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: safePage >= totalPages ? '#f1f5f9' : '#ffffff', color: safePage >= totalPages ? '#94a3b8' : '#334155', fontSize: '12.5px', fontWeight: 600, cursor: safePage >= totalPages ? 'not-allowed' : 'pointer' }}
              >
                Próxima <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </>
      )}

      {recordingToDelete && (
        <div
          data-testid="delete-recording-backdrop"
          onClick={(e) => e.stopPropagation()}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '20px' }}
        >
          <div
            data-testid="delete-recording-modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '26px', width: '100%', maxWidth: '430px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}
          >
            <div style={{ width: '50px', height: '50px', borderRadius: '50%', background: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <Trash2 size={24} />
            </div>
            <h4 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
              Excluir Gravação
            </h4>
            <p style={{ margin: '0 0 20px', fontSize: '13.5px', color: '#64748b', lineHeight: 1.5 }}>
              Tem certeza que deseja excluir <strong style={{ color: '#0f172a' }}>"{recordingToDelete.title || 'Gravação da Reunião'}"</strong>?
              O arquivo será removido permanentemente do sistema e do Backblaze B2.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setRecordingToDelete(null)}
                disabled={deletingRecording}
                data-testid="btn-cancel-delete-recording"
                style={{ padding: '9px 18px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: '13px', fontWeight: 600, cursor: deletingRecording ? 'not-allowed' : 'pointer' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRecording}
                disabled={deletingRecording}
                data-testid="btn-confirm-delete-recording"
                style={{ padding: '9px 18px', borderRadius: '8px', border: 'none', background: '#ef4444', color: '#ffffff', fontSize: '13px', fontWeight: 700, cursor: deletingRecording ? 'not-allowed' : 'pointer', opacity: deletingRecording ? 0.75 : 1 }}
              >
                {deletingRecording ? 'Excluindo...' : 'Excluir Gravação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
