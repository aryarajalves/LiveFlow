import React, { useState, useEffect, useCallback, useContext } from 'react';
import { BarChart3, Plus, Trash2, Users, MousePointerClick, AlertCircle, MessageCircle, Clock, Sparkles, Download } from 'lucide-react';
import PaginationBar from './PaginationBar';
import RetentionChartSvg from './RetentionChartSvg';
import VideoTranscribingModal from './VideoTranscribingModal';
import { ToastContext } from '../../context/ToastContext';

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Hoje' },
  { key: '7d', label: '7 dias' },
  { key: '30d', label: '30 dias' },
  { key: 'all', label: 'Todo período' },
];

function formatMmSs(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function WebinarRetentionTab({ webinarId, pins = [], videoTranscript = [], videoDurationSec = 0, onChangePins }) {
  const [period, setPeriod] = useState('all');
  const [selectedPinOffset, setSelectedPinOffset] = useState(null);
  const [offerFilter, setOfferFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState(null);
  const [generatingPins, setGeneratingPins] = useState(false);
  const [generatingModalOpen, setGeneratingModalOpen] = useState(false);
  const [exportingFmt, setExportingFmt] = useState(null);

  const [pinLabel, setPinLabel] = useState('');
  const [pinMin, setPinMin] = useState('');
  const [pinSec, setPinSec] = useState('');
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };
  const hasTranscript = Array.isArray(videoTranscript) && videoTranscript.length > 0;

  const fetchMetrics = useCallback(async () => {
    if (!webinarId) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const params = new URLSearchParams({ period, offer_filter: offerFilter, sort_order: sortOrder, page: String(page), limit: '10' });
      if (selectedPinOffset !== null) params.set('pin_offset', String(selectedPinOffset));
      if (videoDurationSec > 0) params.set('duration_seconds', String(Math.round(videoDurationSec)));
      const res = await fetch(`/api/v1/webinars/${webinarId}/retention-metrics?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        setMetrics(await res.json());
      }
    } catch {
      // Erro de rede tratado silenciosamente na atualização de métricas
    } finally {
      setLoading(false);
    }
  }, [webinarId, period, offerFilter, sortOrder, page, selectedPinOffset, videoDurationSec]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const handleAddPin = () => {
    const label = pinLabel.trim();
    if (!label) return;
    const offsetSeconds = Math.max(0, (parseInt(pinMin, 10) || 0) * 60 + Math.min(59, parseInt(pinSec, 10) || 0));
    const nextPins = [
      ...(Array.isArray(pins) ? pins : []),
      { id: `pin-${Date.now()}`, label, offset_seconds: offsetSeconds },
    ].sort((a, b) => a.offset_seconds - b.offset_seconds);
    if (onChangePins) onChangePins(nextPins);
    setPinLabel('');
    setPinMin('');
    setPinSec('');
  };

  const handleRemovePin = (pinId) => {
    const nextPins = (Array.isArray(pins) ? pins : []).filter((p) => p.id !== pinId);
    if (onChangePins) onChangePins(nextPins);
  };

  const handleGeneratePinsWithAI = async () => {
    if (!hasTranscript || generatingPins) return;
    setGeneratingPins(true);
    setGeneratingModalOpen(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch('/api/v1/webinars/ai/generate-retention-pins', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          webinar_id: webinarId,
          transcript: videoTranscript,
          max_pins: 6,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Falha ao gerar etapas com IA.');
      const generated = Array.isArray(data.pins) ? data.pins : [];
      if (onChangePins) onChangePins(generated);
      addToast(`${generated.length} etapas geradas com IA! Clique em Atualizar Webinar para salvar.`, 'success');
    } catch (err) {
      addToast(err.message || 'Erro ao gerar etapas com IA.', 'error');
    } finally {
      setGeneratingPins(false);
      setGeneratingModalOpen(false);
    }
  };

  const handleExportLeads = async (fmt) => {
    if (!webinarId || exportingFmt) return;
    setExportingFmt(fmt);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const params = new URLSearchParams({ period, offer_filter: offerFilter, sort_order: sortOrder, format: fmt });
      if (selectedPinOffset !== null) params.set('pin_offset', String(selectedPinOffset));
      const res = await fetch(`/api/v1/webinars/${webinarId}/retention-metrics/export?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Falha ao exportar lista de leads.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leads-retencao-${webinarId}-${offerFilter}.${fmt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast(`Lista exportada em .${fmt.toUpperCase()} com sucesso!`, 'success');
    } catch (err) {
      addToast(err.message || 'Erro ao exportar leads.', 'error');
    } finally {
      setExportingFmt(null);
    }
  };

  if (!webinarId) {
    return (
      <div style={{ padding: '28px', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
        Salve o webinar primeiro para acompanhar a retenção e o funil da live.
      </div>
    );
  }

  const summary = metrics?.summary || { total_leads: 0, offer_reached_count: 0, offer_clicked_count: 0, offer_not_clicked_count: 0, whatsapp_clicked_count: 0 };
  const displayPins = Array.isArray(metrics?.pins) ? metrics.pins : [];
  const leadsData = metrics?.leads || { items: [], total: 0, page: 1, total_pages: 1 };

  return (
    <div data-testid="pane-retention" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Cabeçalho e filtro de período */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart3 size={18} style={{ color: '#4f46e5' }} />
          <div>
            <h4 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>Retenção & Funil da Live</h4>
            <span style={{ fontSize: '12px', color: '#64748b' }}>Acompanhe onde a audiência permanece e quem chegou até a oferta.</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => { setPeriod(opt.key); setPage(1); }}
                data-testid={`retention-period-${opt.key}`}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: `1px solid ${active ? '#4f46e5' : '#cbd5e1'}`,
                  background: active ? '#eef2ff' : '#ffffff',
                  color: active ? '#4338ca' : '#475569',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards de resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
        <div style={{ padding: '12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px' }}><Users size={13} /> Inscritos</div>
          <strong style={{ fontSize: '20px', color: '#0f172a' }} data-testid="retention-total-leads">{summary.total_leads}</strong>
        </div>
        <div style={{ padding: '12px', borderRadius: '10px', background: '#eef2ff', border: '1px solid #c7d2fe' }}>
          <div style={{ fontSize: '11.5px', color: '#4338ca', display: 'flex', alignItems: 'center', gap: '5px' }}><Clock size={13} /> Viram a Oferta</div>
          <strong style={{ fontSize: '20px', color: '#3730a3' }} data-testid="retention-offer-reached">{summary.offer_reached_count}</strong>
        </div>
        <div style={{ padding: '12px', borderRadius: '10px', background: '#ecfdf5', border: '1px solid #a7f3d0' }}>
          <div style={{ fontSize: '11.5px', color: '#047857', display: 'flex', alignItems: 'center', gap: '5px' }}><MousePointerClick size={13} /> Clicaram no Link</div>
          <strong style={{ fontSize: '20px', color: '#065f46' }} data-testid="retention-offer-clicked">{summary.offer_clicked_count}</strong>
        </div>
        <div style={{ padding: '12px', borderRadius: '10px', background: '#fffbeb', border: '1px solid #fde68a' }}>
          <div style={{ fontSize: '11.5px', color: '#b45309', display: 'flex', alignItems: 'center', gap: '5px' }}><AlertCircle size={13} /> Não Clicaram</div>
          <strong style={{ fontSize: '20px', color: '#92400e' }} data-testid="retention-offer-not-clicked">{summary.offer_not_clicked_count}</strong>
        </div>
        <div style={{ padding: '12px', borderRadius: '10px', background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
          <div style={{ fontSize: '11.5px', color: '#15803d', display: 'flex', alignItems: 'center', gap: '5px' }}><MessageCircle size={13} /> Cliques WhatsApp</div>
          <strong style={{ fontSize: '20px', color: '#166534' }} data-testid="retention-whatsapp-clicked">{summary.whatsapp_clicked_count}</strong>
        </div>
      </div>

      {/* Curva SVG de retenção */}
      <RetentionChartSvg
        curvePoints={metrics?.curve_points || []}
        pins={pins?.length ? pins : displayPins}
        totalDuration={metrics?.total_duration || 2700}
        offerTriggerSeconds={metrics?.offer_trigger_seconds ?? null}
      />

      {/* Editor de Pinos / Etapas da Live */}
      <div style={{ padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <strong style={{ fontSize: '13px', color: '#0f172a' }}>Pinos / Etapas da Live (clique em Salvar/Atualizar Webinar para gravar novos pinos)</strong>
          <button
            type="button"
            onClick={handleGeneratePinsWithAI}
            disabled={!hasTranscript || generatingPins}
            data-testid="btn-generate-pins-ai"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 13px',
              borderRadius: '8px',
              border: '1px solid #4f46e5',
              background: hasTranscript ? '#eef2ff' : '#f1f5f9',
              borderColor: hasTranscript ? '#c7d2fe' : '#cbd5e1',
              color: hasTranscript ? '#4f46e5' : '#94a3b8',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: hasTranscript && !generatingPins ? 'pointer' : 'not-allowed',
            }}
          >
            <Sparkles size={14} /> {generatingPins ? 'Gerando Etapas...' : 'Gerar Etapas com IA'}
          </button>
        </div>

        {!hasTranscript && (
          <div
            data-testid="retention-ai-no-transcript-hint"
            style={{ fontSize: '12px', color: '#64748b', background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: '8px', padding: '8px 10px' }}
          >
            Para gerar as etapas automaticamente com IA, transcreva o vídeo primeiro na aba <strong>Dados Gerais</strong>.
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Nome da etapa (ex: Pitch, Oferta)"
            value={pinLabel}
            onChange={(e) => setPinLabel(e.target.value)}
            className="text-input"
            style={{ flex: '1 1 180px' }}
            autoComplete="off"
            data-testid="input-retention-pin-label"
          />
          <input type="number" min="0" max="300" placeholder="Min" value={pinMin} onChange={(e) => setPinMin(e.target.value)} className="time-input" style={{ width: '64px' }} data-testid="input-retention-pin-min" />
          <span>:</span>
          <input type="number" min="0" max="59" placeholder="Seg" value={pinSec} onChange={(e) => setPinSec(e.target.value)} className="time-input" style={{ width: '64px' }} data-testid="input-retention-pin-sec" />
          <button
            type="button"
            onClick={handleAddPin}
            data-testid="btn-add-retention-pin"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            <Plus size={14} /> Adicionar Pino
          </button>
        </div>

        {Array.isArray(pins) && pins.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {pins.map((p) => (
              <span key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', background: '#ffffff', border: '1px solid #cbd5e1', fontSize: '12px', color: '#334155', fontWeight: 600 }}>
                <span>{formatMmSs(p.offset_seconds)} · {p.label}</span>
                <button type="button" onClick={() => handleRemovePin(p.id)} aria-label={`Remover pino ${p.label}`} style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                  <Trash2 size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Barras de funil por pino */}
        {displayPins.length === 0 && (!Array.isArray(pins) || pins.length === 0) ? (
          <div
            data-testid="empty-retention-pins"
            style={{ padding: '14px', textAlign: 'center', fontSize: '12.5px', color: '#64748b', background: '#ffffff', borderRadius: '8px', border: '1px dashed #cbd5e1' }}
          >
            Nenhuma etapa cadastrada ainda. Adicione pinos manualmente acima ou clique em <strong>Gerar Etapas com IA</strong>.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
            {displayPins.map((p) => {
              const isSelected = selectedPinOffset === p.offset_seconds;
              return (
                <button
                  key={p.id || p.label}
                  type="button"
                  onClick={() => { setSelectedPinOffset(isSelected ? null : p.offset_seconds); setPage(1); }}
                  data-testid={`pin-funnel-row-${p.offset_seconds}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: `1px solid ${isSelected ? '#4f46e5' : '#e2e8f0'}`,
                    background: isSelected ? '#eef2ff' : '#ffffff',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#0f172a' }}>
                    {p.formatted_offset} — {p.label}
                  </span>
                  <span style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>
                    {p.reached_count} pessoas ({p.retention_pct}%) · {p.not_clicked_count} sem clique
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Lista de leads filtrável por clique na oferta */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>
            Leads nesta etapa {selectedPinOffset !== null ? `(a partir de ${formatMmSs(selectedPinOffset)})` : ''}
          </strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <select
              value={sortOrder}
              onChange={(e) => { setSortOrder(e.target.value); setPage(1); }}
              data-testid="select-retention-sort-order"
              aria-label="Ordenar por tempo assistido"
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <option value="desc">Maior tempo assistido</option>
              <option value="asc">Menor tempo assistido</option>
            </select>
            <select
              value={offerFilter}
              onChange={(e) => { setOfferFilter(e.target.value); setPage(1); }}
              data-testid="select-retention-lead-filter"
              aria-label="Filtrar contatos por status"
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                minWidth: '195px',
              }}
            >
              <option value="all">Todos os inscritos</option>
              <option value="saw_offer">Viram a oferta</option>
              <option value="clicked">Clicaram no link</option>
              <option value="not_clicked">Não clicaram no link</option>
              <option value="clicked_whatsapp">Clicaram no WhatsApp</option>
            </select>
            <button
              type="button"
              onClick={() => handleExportLeads('txt')}
              disabled={Boolean(exportingFmt)}
              data-testid="btn-export-retention-txt"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontSize: '12px', fontWeight: 700, cursor: exportingFmt ? 'wait' : 'pointer' }}
            >
              <Download size={13} />
              <span>{exportingFmt === 'txt' ? '...' : '.TXT'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportLeads('csv')}
              disabled={Boolean(exportingFmt)}
              data-testid="btn-export-retention-csv"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', borderRadius: '8px', border: 'none', background: '#2563eb', color: '#ffffff', fontSize: '12px', fontWeight: 700, cursor: exportingFmt ? 'wait' : 'pointer' }}
            >
              <Download size={13} />
              <span>{exportingFmt === 'csv' ? '...' : '.CSV'}</span>
            </button>
          </div>
        </div>

        {loading && !metrics ? (
          <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>Carregando métricas...</div>
        ) : leadsData.items.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '13px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            Nenhum lead encontrado para este filtro.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {leadsData.items.map((lead) => (
              <div
                key={lead.id}
                data-testid={`retention-lead-${lead.id}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '10px 14px', borderRadius: '8px', background: '#ffffff', border: '1px solid #e2e8f0' }}
              >
                <div>
                  <strong style={{ fontSize: '13px', color: '#0f172a' }}>{lead.name}</strong>
                  <span style={{ fontSize: '12px', color: '#64748b', marginLeft: '8px' }} data-testid={`retention-lead-phone-${lead.id}`}>
                    {String(lead.phone || '').replace(/\s+/g, '')}
                  </span>
                  {(lead.access_count || 1) > 1 && (
                    <span
                      data-testid={`retention-lead-accesses-${lead.id}`}
                      style={{ fontSize: '11px', fontWeight: 600, color: '#475569', background: '#f1f5f9', padding: '2px 7px', borderRadius: '999px', marginLeft: '8px' }}
                    >
                      {lead.access_count} acessos
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#4338ca', background: '#eef2ff', padding: '2px 8px', borderRadius: '999px' }}>
                    Assistiu {formatMmSs(lead.watch_time_seconds)}
                  </span>
                  {lead.clicked_support_whatsapp && (
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        background: '#f0fdf4',
                        color: '#15803d',
                        border: '1px solid #86efac',
                      }}
                    >
                      Clicou no WhatsApp
                    </span>
                  )}
                  <span
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: lead.clicked_offer ? '#ecfdf5' : '#fffbeb',
                      color: lead.clicked_offer ? '#047857' : '#b45309',
                      border: `1px solid ${lead.clicked_offer ? '#a7f3d0' : '#fde68a'}`,
                    }}
                  >
                    {lead.clicked_offer ? 'Clicou na oferta' : 'Não clicou no link'}
                  </span>
                </div>
              </div>
            ))}
            <PaginationBar
              page={leadsData.page}
              totalPages={leadsData.total_pages}
              totalItems={leadsData.total}
              onPrev={() => setPage((p) => Math.max(1, p - 1))}
              onNext={() => setPage((p) => Math.min(leadsData.total_pages, p + 1))}
              testIdPrefix="retention-leads"
            />
          </div>
        )}
      </div>
      <VideoTranscribingModal
        isOpen={generatingPins && generatingModalOpen}
        onMinimize={() => setGeneratingModalOpen(false)}
        title="Gerando Etapas com IA"
        description="Aguarde enquanto a IA analisa a transcrição do vídeo e identifica as principais etapas da live."
        statusLabel="Analisando transcrição e criando pinos..."
        modalTestId="ai-generating-pins-modal"
        backdropTestId="ai-generating-pins-backdrop"
        minimizeButtonTestId="btn-minimize-generating-pins-modal"
      />
    </div>
  );
}
