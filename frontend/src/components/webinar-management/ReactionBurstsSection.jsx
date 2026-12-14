import React, { useState, useContext } from 'react';
import { Plus, Trash2, Sparkles, Pencil, Check, X } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';
import VideoTranscribingModal from './VideoTranscribingModal';

const INTENSITY_LABELS = { low: 'Leve', medium: 'Média', high: 'Chuva Forte' };

function formatMmSs(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function ReactionBurstsSection({
  webinarId,
  videoTranscript = [],
  reactionBursts = [],
  onChangeBursts,
}) {
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };
  const hasTranscript = Array.isArray(videoTranscript) && videoTranscript.length > 0;

  const [burstMin, setBurstMin] = useState('15');
  const [burstSec, setBurstSec] = useState('0');
  const [burstEmoji, setBurstEmoji] = useState('👏');
  const [burstIntensity, setBurstIntensity] = useState('high');
  const [burstDuration, setBurstDuration] = useState('5');
  const [generatingBursts, setGeneratingBursts] = useState(false);
  const [generatingModalOpen, setGeneratingModalOpen] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editMin, setEditMin] = useState('0');
  const [editSec, setEditSec] = useState('0');
  const [editLabel, setEditLabel] = useState('');
  const [editEmoji, setEditEmoji] = useState('👏');
  const [editIntensity, setEditIntensity] = useState('medium');
  const [editDuration, setEditDuration] = useState('5');

  const handleAddBurst = () => {
    const offsetSeconds = Math.max(0, (parseInt(burstMin, 10) || 0) * 60 + Math.min(59, parseInt(burstSec, 10) || 0));
    const newBurst = {
      id: `burst-${Date.now()}`,
      offset_seconds: offsetSeconds,
      emoji: burstEmoji,
      intensity: burstIntensity,
      duration_seconds: Math.max(3, Math.min(10, parseInt(burstDuration, 10) || 5)),
      label: burstEmoji === '👏' ? 'Chuva de palmas' : 'Chuva de reações',
    };
    const next = [...reactionBursts, newBurst].sort((a, b) => a.offset_seconds - b.offset_seconds);
    if (onChangeBursts) onChangeBursts(next);
    addToast('Chuva de reações adicionada! Clique em Salvar/Atualizar Webinar para gravar.', 'success');
  };

  const handleRemoveBurst = (burstId) => {
    if (onChangeBursts) onChangeBursts(reactionBursts.filter((b) => b.id !== burstId));
  };

  const startEditing = (b) => {
    const total = Math.max(0, Math.floor(Number(b.offset_seconds || 0)));
    setEditingId(b.id);
    setEditMin(String(Math.floor(total / 60)));
    setEditSec(String(total % 60));
    setEditLabel(b.label || 'Chuva de reações');
    setEditEmoji(b.emoji || '👏');
    setEditIntensity(b.intensity || 'medium');
    setEditDuration(String(b.duration_seconds || 5));
  };

  const handleSaveEdit = (burstId) => {
    const offsetSeconds = Math.max(0, (parseInt(editMin, 10) || 0) * 60 + Math.min(59, parseInt(editSec, 10) || 0));
    const next = reactionBursts
      .map((b) =>
        b.id === burstId
          ? {
              ...b,
              offset_seconds: offsetSeconds,
              label: editLabel.trim() || 'Chuva de reações',
              emoji: editEmoji,
              intensity: editIntensity,
              duration_seconds: Math.max(3, Math.min(10, parseInt(editDuration, 10) || 5)),
            }
          : b
      )
      .sort((a, b) => a.offset_seconds - b.offset_seconds);
    if (onChangeBursts) onChangeBursts(next);
    setEditingId(null);
    addToast('Chuva de reações atualizada! Clique em Salvar/Atualizar Webinar para gravar.', 'success');
  };

  const handleGenerateWithAI = async () => {
    if (!hasTranscript || generatingBursts) return;
    setGeneratingBursts(true);
    setGeneratingModalOpen(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch('/api/v1/webinars/ai/generate-reaction-bursts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ webinar_id: webinarId || null, transcript: videoTranscript, max_bursts: 5 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Falha ao gerar chuvas com IA.');
      const generated = Array.isArray(data.bursts) ? data.bursts : [];
      if (onChangeBursts) onChangeBursts(generated);
      addToast(`${generated.length} chuvas de palmas sugeridas pela IA!`, 'success');
    } catch (err) {
      addToast(err.message || 'Erro ao gerar chuvas com IA.', 'error');
    } finally {
      setGeneratingBursts(false);
      setGeneratingModalOpen(false);
    }
  };

  return (
    <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Sparkles size={17} style={{ color: '#4f46e5' }} />
          <strong style={{ fontSize: '14px', color: '#0f172a' }}>Chuva de Palmas & Reações Programadas</strong>
        </div>
        <button
          type="button"
          disabled={!hasTranscript || generatingBursts}
          onClick={handleGenerateWithAI}
          data-testid="btn-generate-bursts-ai"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: `1px solid ${hasTranscript ? '#c7d2fe' : '#cbd5e1'}`, background: hasTranscript ? '#eef2ff' : '#f1f5f9', color: hasTranscript ? '#4f46e5' : '#94a3b8', fontSize: '12px', fontWeight: 600, cursor: hasTranscript && !generatingBursts ? 'pointer' : 'not-allowed' }}
        >
          <Sparkles size={13} /> {generatingBursts ? 'Gerando...' : 'Gerar com IA'}
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <input type="number" min="0" max="360" className="time-input" value={burstMin} onChange={(e) => setBurstMin(e.target.value)} data-testid="input-burst-min" />
          <span>:</span>
          <input type="number" min="0" max="59" className="time-input" value={burstSec} onChange={(e) => setBurstSec(e.target.value)} data-testid="input-burst-sec" />
        </div>
        <select className="text-input select-input" value={burstEmoji} onChange={(e) => setBurstEmoji(e.target.value)} data-testid="select-burst-emoji">
          <option value="👏">👏 Palmas</option>
          <option value="🔥">🔥 Fogo</option>
          <option value="❤️">❤️ Corações</option>
          <option value="🎉">🎉 Festa</option>
          <option value="mixed">✨ Misto</option>
        </select>
        <select className="text-input select-input" value={burstIntensity} onChange={(e) => setBurstIntensity(e.target.value)} data-testid="select-burst-intensity">
          <option value="low">Leve (8)</option>
          <option value="medium">Média (16)</option>
          <option value="high">Chuva Forte (26)</option>
        </select>
        <select className="text-input select-input" value={burstDuration} onChange={(e) => setBurstDuration(e.target.value)} data-testid="select-burst-duration">
          <option value="3">3s</option>
          <option value="5">5s</option>
          <option value="8">8s</option>
        </select>
        <button
          type="button"
          onClick={handleAddBurst}
          data-testid="btn-add-burst"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 13px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
        >
          <Plus size={14} /> Adicionar
        </button>
      </div>

      {reactionBursts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {reactionBursts.map((b) =>
            editingId === b.id ? (
              <div
                key={b.id}
                data-testid={`edit-burst-row-${b.id}`}
                style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', padding: '10px 12px', borderRadius: '8px', background: '#eef2ff', border: '1px solid #c7d2fe' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <input type="number" min="0" max="360" className="time-input" style={{ width: '50px' }} value={editMin} onChange={(e) => setEditMin(e.target.value)} data-testid="edit-burst-min" />
                  <span>:</span>
                  <input type="number" min="0" max="59" className="time-input" style={{ width: '50px' }} value={editSec} onChange={(e) => setEditSec(e.target.value)} data-testid="edit-burst-sec" />
                </div>
                <input type="text" className="text-input" style={{ flex: '1 1 140px', padding: '7px 10px' }} value={editLabel} onChange={(e) => setEditLabel(e.target.value)} autoComplete="off" data-testid="edit-burst-label" />
                <select className="text-input select-input" style={{ padding: '7px 10px' }} value={editEmoji} onChange={(e) => setEditEmoji(e.target.value)} data-testid="edit-burst-emoji">
                  <option value="👏">👏 Palmas</option>
                  <option value="🔥">🔥 Fogo</option>
                  <option value="❤️">❤️ Corações</option>
                  <option value="🎉">🎉 Festa</option>
                  <option value="mixed">✨ Misto</option>
                </select>
                <select className="text-input select-input" style={{ padding: '7px 10px' }} value={editIntensity} onChange={(e) => setEditIntensity(e.target.value)} data-testid="edit-burst-intensity">
                  <option value="low">Leve (8)</option>
                  <option value="medium">Média (16)</option>
                  <option value="high">Chuva Forte (26)</option>
                </select>
                <select className="text-input select-input" style={{ padding: '7px 10px' }} value={editDuration} onChange={(e) => setEditDuration(e.target.value)} data-testid="edit-burst-duration">
                  {[3, 4, 5, 6, 7, 8, 10].map((sec) => (
                    <option key={sec} value={String(sec)}>{sec}s</option>
                  ))}
                </select>
                <button type="button" onClick={() => handleSaveEdit(b.id)} data-testid="btn-save-edit-burst" title="Salvar edição" style={{ border: 'none', background: '#4f46e5', color: '#ffffff', borderRadius: '6px', padding: '7px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                  <Check size={14} />
                </button>
                <button type="button" onClick={() => setEditingId(null)} data-testid="btn-cancel-edit-burst" title="Cancelar edição" style={{ border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', borderRadius: '6px', padding: '7px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div key={b.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '8px', background: '#ffffff', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '12.5px', color: '#0f172a' }}>
                  <strong>{formatMmSs(b.offset_seconds)}</strong> · {b.emoji === 'mixed' ? '✨ Misto' : b.emoji} · {b.label || 'Chuva de reações'} ({INTENSITY_LABELS[b.intensity] || b.intensity}, {b.duration_seconds}s)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button type="button" onClick={() => startEditing(b)} data-testid={`btn-edit-burst-${b.id}`} aria-label="Editar chuva" title="Editar reação/intensidade" style={{ border: 'none', background: 'transparent', color: '#4f46e5', cursor: 'pointer', display: 'inline-flex' }}>
                    <Pencil size={14} />
                  </button>
                  <button type="button" onClick={() => handleRemoveBurst(b.id)} aria-label="Remover chuva" title="Remover chuva" style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', display: 'inline-flex' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}

      <VideoTranscribingModal
        isOpen={generatingBursts && generatingModalOpen}
        onMinimize={() => setGeneratingModalOpen(false)}
        title="Gerando Chuva de Palmas com IA"
        description="Aguarde enquanto a IA identifica os momentos de maior impacto na transcrição do vídeo."
        statusLabel="Analisando picos de engajamento..."
        modalTestId="ai-generating-bursts-modal"
        backdropTestId="ai-generating-bursts-backdrop"
      />
    </div>
  );
}
