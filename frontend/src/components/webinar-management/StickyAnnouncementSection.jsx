import React from 'react';
import { Pin } from 'lucide-react';

export default function StickyAnnouncementSection({ stickyAnnouncement, onChange }) {
  const data = stickyAnnouncement || {
    enabled: false,
    text: '',
    cta_label: '',
    cta_url: '',
    trigger_seconds: 0,
  };

  const totalSec = Math.max(0, Number(data.trigger_seconds || 0));
  const minVal = Math.floor(totalSec / 60);
  const secVal = totalSec % 60;

  const update = (patch) => {
    if (onChange) onChange({ ...data, ...patch });
  };

  const handleTimeChange = (nextMin, nextSec) => {
    const safeMin = Math.max(0, Math.min(360, Number.isFinite(nextMin) ? nextMin : 0));
    const safeSec = Math.max(0, Math.min(59, Number.isFinite(nextSec) ? nextSec : 0));
    update({ trigger_seconds: safeMin * 60 + safeSec });
  };

  return (
    <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Pin size={17} style={{ color: '#4f46e5' }} />
        <strong style={{ fontSize: '14px', color: '#0f172a' }}>Anúncio Fixado no Topo do Chat (Sticky Announcement)</strong>
      </div>

      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={Boolean(data.enabled)}
          onChange={(e) => update({ enabled: e.target.checked })}
          data-testid="checkbox-sticky-enabled"
        />
        <span>Fixar uma mensagem destacada no topo do chat a partir de um minuto específico (fica visível mesmo com a rolagem)</span>
      </label>

      {data.enabled && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 160px', gap: '10px', alignItems: 'end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Mensagem do anúncio fixado</label>
              <input
                type="text"
                name="sticky_announcement_text"
                className="text-input"
                placeholder="Ex: 🎁 Bônus especial liberado! Clique no botão abaixo para garantir sua vaga."
                value={data.text || ''}
                onChange={(e) => update({ text: e.target.value })}
                autoComplete="off"
                data-testid="input-sticky-text"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Aparecer em (Min : Seg)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <input
                  type="number"
                  min="0"
                  max="360"
                  className="time-input"
                  value={minVal}
                  onChange={(e) => handleTimeChange(parseInt(e.target.value, 10) || 0, secVal)}
                  data-testid="input-sticky-min"
                />
                <span>:</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  className="time-input"
                  value={secVal}
                  onChange={(e) => handleTimeChange(minVal, parseInt(e.target.value, 10) || 0)}
                  data-testid="input-sticky-sec"
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '220px minmax(0, 1fr)', gap: '10px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Texto do botão (opcional)</label>
              <input
                type="text"
                name="sticky_announcement_cta_label"
                className="text-input"
                placeholder="Ex: Garantir minha vaga"
                value={data.cta_label || ''}
                onChange={(e) => update({ cta_label: e.target.value })}
                autoComplete="off"
                data-testid="input-sticky-cta-label"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Link do botão (opcional, https://...)</label>
              <input
                type="url"
                name="sticky_announcement_cta_url"
                className="text-input"
                placeholder="https://pay.hotmart.com/..."
                value={data.cta_url || ''}
                onChange={(e) => update({ cta_url: e.target.value })}
                autoComplete="off"
                data-testid="input-sticky-cta-url"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
