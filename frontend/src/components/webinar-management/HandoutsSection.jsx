import React, { useState, useContext } from 'react';
import { FileDown, UploadCloud, Plus, Trash2, ExternalLink, Pencil, Check, X, Sparkles } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';
import VideoTranscribingModal from './VideoTranscribingModal';

function formatMmSs(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function isSafeHandoutUrl(url) {
  const cleaned = String(url || '').trim();
  return /^https?:\/\/.+/i.test(cleaned) || cleaned.startsWith('/api/');
}

const ACCEPTED_FILES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.png,.jpg,.jpeg,.webp';

export default function HandoutsSection({
  isMeeting = false,
  handouts = [],
  reactionsEnabled = true,
  showReactionNames = true,
  onChangeHandouts,
  onChangeReactionsEnabled,
  onChangeShowReactionNames,
}) {
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };

  const [handoutTitle, setHandoutTitle] = useState('');
  const [handoutUrl, setHandoutUrl] = useState('');
  const [handoutMin, setHandoutMin] = useState('10');
  const [handoutSec, setHandoutSec] = useState('0');
  const [releaseOnStart, setReleaseOnStart] = useState(true);

  const [uploadingHandout, setUploadingHandout] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState('');

  // Estado de edição inline de um material existente
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editMin, setEditMin] = useState('0');
  const [editSec, setEditSec] = useState('0');

  const uploadFileToServer = async (file, onSuccess) => {
    setUploadingHandout(true);
    setUploadingFileName(file.name);
    setUploadModalOpen(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/v1/webinars/handouts/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fallbackMsg = res.status === 413 ? 'Arquivo muito grande. O limite máximo é 25 MB.' : 'Falha ao enviar arquivo.';
        throw new Error(data.detail || fallbackMsg);
      }
      onSuccess(data);
    } catch (err) {
      addToast(err.message || 'Erro ao fazer upload do material.', 'error');
    } finally {
      setUploadingHandout(false);
      setUploadModalOpen(false);
    }
  };

  const handleHandoutFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await uploadFileToServer(file, (data) => {
      setHandoutUrl(data.public_url || '');
      if (!handoutTitle.trim()) {
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setHandoutTitle(cleanTitle || file.name);
      }
      addToast('Arquivo carregado! Clique em + Adicionar para incluir na live.', 'success');
    });
  };

  const handleEditFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await uploadFileToServer(file, (data) => {
      setEditUrl(data.public_url || '');
      if (!editTitle.trim()) {
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setEditTitle(cleanTitle || file.name);
      }
      addToast('Novo arquivo enviado! Clique em Salvar para confirmar a edição.', 'success');
    });
  };

  const handleAddHandout = () => {
    const title = handoutTitle.trim();
    const url = handoutUrl.trim();
    if (!title || !isSafeHandoutUrl(url)) {
      addToast('Informe o título e uma URL válida (ou suba um arquivo) para o material.', 'error');
      return;
    }
    const offsetSeconds = isMeeting ? 0 : Math.max(0, (parseInt(handoutMin, 10) || 0) * 60 + Math.min(59, parseInt(handoutSec, 10) || 0));
    const newHandout = {
      id: `handout-${Date.now()}`,
      title,
      url,
      offset_seconds: offsetSeconds,
      ...(isMeeting ? { release_on_start: Boolean(releaseOnStart) } : {}),
    };
    const next = [...handouts, newHandout].sort((a, b) => a.offset_seconds - b.offset_seconds);
    if (onChangeHandouts) onChangeHandouts(next);
    setHandoutTitle('');
    setHandoutUrl('');
  };

  const startEdit = (h) => {
    const sec = Math.max(0, Number(h.offset_seconds || 0));
    setEditingId(h.id);
    setEditTitle(h.title || '');
    setEditUrl(h.url || '');
    setEditMin(String(Math.floor(sec / 60)));
    setEditSec(String(sec % 60));
  };

  const handleSaveEdit = () => {
    const title = editTitle.trim();
    const url = editUrl.trim();
    if (!title || !isSafeHandoutUrl(url)) {
      addToast('Informe um título e uma URL/arquivo válido para salvar o material.', 'error');
      return;
    }
    const offsetSeconds = Math.max(0, (parseInt(editMin, 10) || 0) * 60 + Math.min(59, parseInt(editSec, 10) || 0));
    const next = handouts
      .map((h) => (h.id === editingId ? { ...h, title, url, offset_seconds: offsetSeconds } : h))
      .sort((a, b) => a.offset_seconds - b.offset_seconds);
    if (onChangeHandouts) onChangeHandouts(next);
    setEditingId(null);
    addToast('Material atualizado! Clique em Atualizar Webinar para gravar.', 'success');
  };

  const handleRemoveHandout = (handoutId) => {
    if (onChangeHandouts) onChangeHandouts(handouts.filter((h) => h.id !== handoutId));
    if (editingId === handoutId) setEditingId(null);
  };

  return (
    <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <FileDown size={17} style={{ color: '#4f46e5' }} />
        <strong style={{ fontSize: '14px', color: '#0f172a' }}>Materiais para Download (Handouts) & Reações</strong>
      </div>

      {isMeeting && (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#334155', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={releaseOnStart}
            onChange={(e) => setReleaseOnStart(e.target.checked)}
            data-testid="checkbox-handout-release-on-start"
          />
          <span>Liberar automaticamente desde o início da call (desmarque para liberar manualmente com 1 clique ao vivo)</span>
        </label>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMeeting ? 'minmax(0, 1fr) minmax(0, 1fr) auto auto' : 'minmax(0, 1fr) minmax(0, 1fr) auto 120px auto', gap: '8px', alignItems: 'center' }}>
        <input
          type="text"
          className="text-input"
          placeholder="Título do material (ex: PDF da Aula)"
          value={handoutTitle}
          onChange={(e) => setHandoutTitle(e.target.value)}
          autoComplete="off"
          data-testid="input-handout-title"
        />
        <input
          type="url"
          className="text-input"
          placeholder="https://... ou suba um arquivo"
          value={handoutUrl}
          onChange={(e) => setHandoutUrl(e.target.value)}
          autoComplete="off"
          data-testid="input-handout-url"
        />
        <label
          data-testid="btn-upload-handout"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 11px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca', fontSize: '12px', fontWeight: 600, cursor: uploadingHandout ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}
        >
          <UploadCloud size={14} />
          <span>{uploadingHandout ? 'Enviando...' : 'Subir Arquivo'}</span>
          <input
            type="file"
            accept={ACCEPTED_FILES}
            disabled={uploadingHandout}
            onChange={handleHandoutFileUpload}
            style={{ display: 'none' }}
            data-testid="file-input-handout"
          />
        </label>
        {!isMeeting && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input type="number" min="0" max="360" className="time-input" value={handoutMin} onChange={(e) => setHandoutMin(e.target.value)} data-testid="input-handout-min" />
            <span>:</span>
            <input type="number" min="0" max="59" className="time-input" value={handoutSec} onChange={(e) => setHandoutSec(e.target.value)} data-testid="input-handout-sec" />
          </div>
        )}
        <button
          type="button"
          onClick={handleAddHandout}
          data-testid="btn-add-handout"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 13px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
        >
          <Plus size={14} /> Adicionar
        </button>
      </div>

      {handouts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {handouts.map((h) => {
            const isEditingItem = editingId === h.id;
            const safeUrl = isSafeHandoutUrl(h.url) ? h.url : '';
            if (isEditingItem) {
              return (
                <div
                  key={h.id}
                  data-testid={`handout-edit-row-${h.id}`}
                  style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px 12px', borderRadius: '8px', background: '#eef2ff', border: '1px solid #c7d2fe' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto 115px', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="text-input"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      autoComplete="off"
                      placeholder="Título do material"
                      data-testid={`input-edit-handout-title-${h.id}`}
                    />
                    <input
                      type="url"
                      className="text-input"
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      autoComplete="off"
                      placeholder="https://..."
                      data-testid={`input-edit-handout-url-${h.id}`}
                    />
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#ffffff', color: '#4338ca', fontSize: '12px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      <UploadCloud size={13} />
                      <span>Trocar PDF</span>
                      <input type="file" accept={ACCEPTED_FILES} disabled={uploadingHandout} onChange={handleEditFileUpload} style={{ display: 'none' }} data-testid={`file-edit-handout-${h.id}`} />
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input type="number" min="0" max="360" className="time-input" value={editMin} onChange={(e) => setEditMin(e.target.value)} data-testid={`input-edit-handout-min-${h.id}`} />
                      <span>:</span>
                      <input type="number" min="0" max="59" className="time-input" value={editSec} onChange={(e) => setEditSec(e.target.value)} data-testid={`input-edit-handout-sec-${h.id}`} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                    <button type="button" onClick={() => setEditingId(null)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '7px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                      <X size={13} /> Cancelar
                    </button>
                    <button type="button" onClick={handleSaveEdit} data-testid={`btn-save-handout-${h.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '7px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                      <Check size={13} /> Salvar
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div key={h.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 12px', borderRadius: '8px', background: '#ffffff', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12.5px', color: '#0f172a', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <strong>{formatMmSs(h.offset_seconds)}</strong> · {h.title}
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={`btn-open-handout-${h.id}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 9px', borderRadius: '6px', border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca', fontSize: '11.5px', fontWeight: 600, textDecoration: 'none' }}
                    >
                      <ExternalLink size={12} />
                      <span>Abrir PDF</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(h)}
                    aria-label="Editar material"
                    data-testid={`btn-edit-handout-${h.id}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#334155', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
                  >
                    <Pencil size={12} />
                    <span>Editar</span>
                  </button>
                  <button type="button" onClick={() => handleRemoveHandout(h.id)} aria-label="Remover material" style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: '4px' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <label className="checkbox-label" style={{ marginTop: '4px' }}>
        <input
          type="checkbox"
          checked={reactionsEnabled}
          onChange={(e) => onChangeReactionsEnabled && onChangeReactionsEnabled(e.target.checked)}
          data-testid="checkbox-floating-reactions"
        />
        <Sparkles size={14} style={{ color: '#4f46e5' }} />
        <span>Exibir barra de reações flutuantes (❤️ 👏 🔥 🎉) na sala</span>
      </label>

      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={showReactionNames}
          onChange={(e) => onChangeShowReactionNames && onChangeShowReactionNames(e.target.checked)}
          data-testid="checkbox-show-reaction-names"
        />
        <span>Mostrar o nome da pessoa ao lado da reação/palmas na tela</span>
      </label>

      <VideoTranscribingModal
        isOpen={uploadingHandout && uploadModalOpen}
        onMinimize={() => setUploadModalOpen(false)}
        title="Enviando Material"
        description={`Aguarde enquanto o arquivo "${uploadingFileName}" é enviado com segurança para o servidor.`}
        statusLabel="Fazendo upload do arquivo..."
        modalTestId="handout-uploading-modal"
        backdropTestId="handout-uploading-backdrop"
        minimizeButtonTestId="btn-minimize-handout-upload-modal"
      />
    </div>
  );
}
