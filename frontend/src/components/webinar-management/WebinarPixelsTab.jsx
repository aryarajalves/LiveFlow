import React from 'react';
import { Activity, CheckCircle2, AlertTriangle } from 'lucide-react';

const META_RE = /^\d{5,25}$/;
const GTM_RE = /^GTM-[A-Z0-9]{4,20}$/i;
const TIKTOK_RE = /^[A-Z0-9]{6,32}$/i;

const STAGE_ROWS = [
  { stage: 'Abriu a Página de Inscrição', meta: 'PageView', gtm: 'webinar_landing_view', tiktok: 'PageView' },
  { stage: 'Concluiu Inscrição (Lead)', meta: 'Lead', gtm: 'webinar_lead_registered', tiktok: 'CompleteRegistration' },
  { stage: 'Entrou na Sala da Live', meta: 'ViewContent', gtm: 'webinar_entered_room', tiktok: 'ViewContent' },
  { stage: 'Viu a Oferta (Pitch)', meta: 'WebinarOfferViewed', gtm: 'webinar_saw_offer', tiktok: 'AddToCart' },
  { stage: 'Clicou no Link da Oferta', meta: 'InitiateCheckout', gtm: 'webinar_clicked_offer', tiktok: 'InitiateCheckout' },
  { stage: 'Clicou no WhatsApp', meta: 'Contact', gtm: 'webinar_clicked_whatsapp', tiktok: 'Contact' },
];

export default function WebinarPixelsTab({ trackingPixels, onChangeTrackingPixels }) {
  const pixels = trackingPixels || { meta_pixel_id: '', gtm_id: '', tiktok_pixel_id: '' };

  const update = (field, value) => {
    if (onChangeTrackingPixels) {
      onChangeTrackingPixels({ ...pixels, [field]: value });
    }
  };

  const metaVal = String(pixels.meta_pixel_id || '').trim();
  const gtmVal = String(pixels.gtm_id || '').trim();
  const tiktokVal = String(pixels.tiktok_pixel_id || '').trim();

  const metaInvalid = metaVal.length > 0 && !META_RE.test(metaVal);
  const gtmInvalid = gtmVal.length > 0 && !GTM_RE.test(gtmVal);
  const tiktokInvalid = tiktokVal.length > 0 && !TIKTOK_RE.test(tiktokVal);

  return (
    <div className="tab-pane" data-testid="pane-pixels" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ padding: '16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Activity size={18} color="#4f46e5" />
          <div>
            <strong style={{ fontSize: '14px', color: '#0f172a', display: 'block' }}>Pixels & Rastreamento por Etapa</strong>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Informe apenas os IDs oficiais. O LiveFlow injeta os scripts automaticamente e dispara eventos distintos em cada etapa do funil.
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Meta Pixel ID (Facebook / Instagram)</label>
            <input
              type="text"
              name="webinar_meta_pixel_id"
              autoComplete="off"
              className="text-input"
              placeholder="Ex: 123456789012345"
              value={pixels.meta_pixel_id || ''}
              onChange={(e) => update('meta_pixel_id', e.target.value)}
              data-testid="input-meta-pixel-id"
            />
            {metaInvalid && (
              <span style={{ fontSize: '11.5px', color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <AlertTriangle size={12} /> Informe apenas números (5 a 25 dígitos).
              </span>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Google Tag Manager (GTM ID)</label>
            <input
              type="text"
              name="webinar_gtm_id"
              autoComplete="off"
              className="text-input"
              placeholder="Ex: GTM-XXXXXXX"
              value={pixels.gtm_id || ''}
              onChange={(e) => update('gtm_id', e.target.value)}
              data-testid="input-gtm-id"
            />
            {gtmInvalid && (
              <span style={{ fontSize: '11.5px', color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <AlertTriangle size={12} /> Formato esperado: GTM-XXXXXXX.
              </span>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="input-label">TikTok Pixel ID</label>
            <input
              type="text"
              name="webinar_tiktok_pixel_id"
              autoComplete="off"
              className="text-input"
              placeholder="Ex: C12345ABCDE67890"
              value={pixels.tiktok_pixel_id || ''}
              onChange={(e) => update('tiktok_pixel_id', e.target.value)}
              data-testid="input-tiktok-pixel-id"
            />
            {tiktokInvalid && (
              <span style={{ fontSize: '11.5px', color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                <AlertTriangle size={12} /> Use apenas letras e números (6 a 32 caracteres).
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Tabela de eventos disparados por etapa */}
      <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={15} color="#10b981" />
          <strong style={{ fontSize: '13px', color: '#0f172a' }}>Eventos disparados automaticamente por etapa</strong>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', background: '#ffffff', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
            <thead>
              <tr style={{ background: '#f1f5f9', color: '#334155', textAlign: 'left' }}>
                <th style={{ padding: '8px 10px' }}>Etapa do Funil</th>
                <th style={{ padding: '8px 10px' }}>Meta Pixel</th>
                <th style={{ padding: '8px 10px' }}>Google Tag Manager</th>
                <th style={{ padding: '8px 10px' }}>TikTok Pixel</th>
              </tr>
            </thead>
            <tbody>
              {STAGE_ROWS.map((row) => (
                <tr key={row.gtm} style={{ borderTop: '1px solid #e2e8f0', color: '#0f172a' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{row.stage}</td>
                  <td style={{ padding: '8px 10px', color: '#4338ca', fontFamily: 'monospace' }}>{row.meta}</td>
                  <td style={{ padding: '8px 10px', color: '#0f766e', fontFamily: 'monospace' }}>{row.gtm}</td>
                  <td style={{ padding: '8px 10px', color: '#be123c', fontFamily: 'monospace' }}>{row.tiktok}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
