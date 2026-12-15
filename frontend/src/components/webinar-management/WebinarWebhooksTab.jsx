import React, { useState, useContext } from 'react';
import { Webhook, Send, CheckCircle2, Shield, Code2 } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';

const WEBHOOK_EVENTS = [
  {
    key: 'lead_registered',
    label: 'Novo inscrito (Entrou na live)',
    status: 'inscrito',
    description: 'Dispara quando o lead faz a inscrição para assistir à transmissão.',
  },
  {
    key: 'saw_offer',
    label: 'Viu a oferta (Chegou no pitch)',
    status: 'viu_a_oferta',
    description: 'Dispara 1 vez assim que o tempo assistido atinge o minuto da oferta.',
  },
  {
    key: 'clicked_offer',
    label: 'Clicou no link da oferta',
    status: 'clicou_na_oferta',
    description: 'Dispara 1 vez quando o lead clica no botão de checkout da oferta.',
  },
  {
    key: 'clicked_whatsapp',
    label: 'Clicou no botão do WhatsApp',
    status: 'clicou_no_whatsapp',
    description: 'Dispara 1 vez quando o lead clica no suporte via WhatsApp.',
  },
  {
    key: 'watched_end',
    label: 'Chegou ao final do vídeo',
    status: 'assistiu_ate_o_final',
    description: 'Dispara 1 vez quando o lead assiste 90% ou mais da duração da live.',
  },
  {
    key: 'sent_chat_message',
    label: 'Enviou mensagem no chat',
    status: 'enviou_mensagem_chat',
    description: 'Dispara quando um participante real envia uma mensagem no chat.',
  },
];

export default function WebinarWebhooksTab({
  webinarId,
  webinarTitle = 'Sua Live',
  webinarSlug = 'sua-live',
  webhookConfig,
  onChangeWebhookConfig,
}) {
  const cfg = webhookConfig || { enabled: false, url: '', secret: '', events: [] };
  const selectedEvents = Array.isArray(cfg.events) ? cfg.events : [];
  const [testing, setTesting] = useState(false);
  const [testEvent, setTestEvent] = useState('clicked_offer');
  const [secretUnlocked, setSecretUnlocked] = useState(false);
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };

  const updateConfig = (patch) => {
    if (onChangeWebhookConfig) {
      onChangeWebhookConfig({ ...cfg, ...patch });
    }
  };

  const toggleEvent = (eventKey) => {
    const exists = selectedEvents.includes(eventKey);
    const nextEvents = exists
      ? selectedEvents.filter((e) => e !== eventKey)
      : [...selectedEvents, eventKey];
    updateConfig({ events: nextEvents });
  };

  const handleSelectAll = () => {
    const allSelected = selectedEvents.length === WEBHOOK_EVENTS.length;
    updateConfig({ events: allSelected ? [] : WEBHOOK_EVENTS.map((e) => e.key) });
  };

  const handleTestWebhook = async () => {
    const url = String(cfg.url || '').trim();
    if (!url) {
      addToast('Informe a URL do webhook antes de testar.', 'error');
      return;
    }
    if (!webinarId) {
      addToast('Salve o webinar primeiro para enviar um teste de webhook.', 'error');
      return;
    }

    setTesting(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch(`/api/v1/webinars/${webinarId}/webhooks/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          url,
          secret: cfg.secret || '',
          event: testEvent,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Falha ao enviar teste de webhook.');
      addToast(data.message || 'Webhook de teste entregue com sucesso!', 'success');
    } catch (err) {
      addToast(err.message || 'Erro ao testar webhook.', 'error');
    } finally {
      setTesting(false);
    }
  };

  const selectedMeta = WEBHOOK_EVENTS.find((e) => e.key === testEvent) || WEBHOOK_EVENTS[2];
  const sampleJson = JSON.stringify(
    {
      event: selectedMeta.key,
      status: selectedMeta.status,
      status_label: selectedMeta.label,
      test: true,
      webinar: { id: webinarId || 1, title: webinarTitle || 'Sua Live', slug: webinarSlug || 'sua-live' },
      lead: {
        id: 123,
        name: 'Helena Costa',
        phone: '+5541981768460',
        email: 'helena@exemplo.com',
        watch_time_seconds: 873,
        watch_time_formatted: '14:33',
        saw_offer: true,
        clicked_offer: selectedMeta.key === 'clicked_offer',
        clicked_whatsapp: selectedMeta.key === 'clicked_whatsapp',
        utm_source: 'meta_ads',
      },
    },
    null,
    2
  );

  return (
    <div className="tab-pane" data-testid="pane-webhooks" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ padding: '16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Webhook size={18} color="#4f46e5" />
            <div>
              <strong style={{ fontSize: '14px', color: '#0f172a', display: 'block' }}>Webhook de Saída (Zapier, n8n, Make, CRM)</strong>
              <span style={{ fontSize: '12px', color: '#64748b' }}>Envie um JSON automático com nome, telefone e status sempre que um evento acontecer.</span>
            </div>
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(cfg.enabled)}
              onChange={(e) => updateConfig({ enabled: e.target.checked })}
              data-testid="toggle-webhook-enabled"
            />
            <span>Ativar envio automático</span>
          </label>
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="input-label">URL do Webhook (POST JSON)</label>
          <input
            type="url"
            name="webinar_outbound_webhook_url"
            autoComplete="off"
            className="text-input"
            placeholder="https://hooks.zapier.com/hooks/catch/..."
            value={cfg.url || ''}
            onChange={(e) => updateConfig({ url: e.target.value })}
            data-testid="input-webhook-url"
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="input-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Shield size={13} color="#4f46e5" />
            <span>Token / Secret Opcional (Header X-Webhook-Secret)</span>
          </label>
          <input
            type="password"
            name="webinar_outbound_webhook_secret_token"
            autoComplete="new-password"
            readOnly={!secretUnlocked}
            onFocus={() => setSecretUnlocked(true)}
            className="text-input"
            placeholder="Opcional — usado para validar a origem no seu servidor/n8n"
            value={cfg.secret || ''}
            onChange={(e) => updateConfig({ secret: e.target.value })}
            data-testid="input-webhook-secret"
          />
        </div>
      </div>

      {/* Eventos */}
      <div style={{ padding: '16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>Eventos que disparam o Webhook ({selectedEvents.length}/{WEBHOOK_EVENTS.length})</strong>
          <button
            type="button"
            onClick={handleSelectAll}
            data-testid="btn-webhook-toggle-all"
            style={{ background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '5px 10px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
          >
            {selectedEvents.length === WEBHOOK_EVENTS.length ? 'Desmarcar todos' : 'Marcar todos'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '10px' }}>
          {WEBHOOK_EVENTS.map((ev) => {
            const checked = selectedEvents.includes(ev.key);
            return (
              <label
                key={ev.key}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${checked ? '#4f46e5' : '#e2e8f0'}`,
                  background: checked ? '#eef2ff' : '#f8fafc',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleEvent(ev.key)}
                  data-testid={`checkbox-webhook-event-${ev.key}`}
                  style={{ marginTop: '3px' }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>{ev.label}</span>
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>{ev.description}</span>
                  <span style={{ fontSize: '11px', color: '#4338ca', fontWeight: 600 }}>status: "{ev.status}"</span>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Teste + Exemplo JSON */}
      <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Code2 size={15} color="#4f46e5" />
            <strong style={{ fontSize: '13px', color: '#0f172a' }}>Testar envio & Formato do JSON</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={testEvent}
              onChange={(e) => setTestEvent(e.target.value)}
              data-testid="select-webhook-test-event"
              style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '12px', fontWeight: 600, color: '#0f172a' }}
            >
              {WEBHOOK_EVENTS.map((ev) => (
                <option key={ev.key} value={ev.key}>{ev.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={testing}
              data-testid="btn-test-webhook"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: testing ? 'wait' : 'pointer', opacity: testing ? 0.7 : 1 }}
            >
              {testing ? <CheckCircle2 size={14} /> : <Send size={14} />}
              <span>{testing ? 'Enviando teste...' : 'Testar Webhook'}</span>
            </button>
          </div>
        </div>

        <pre
          data-testid="webhook-json-preview"
          style={{ margin: 0, padding: '12px', borderRadius: '8px', background: '#0f172a', color: '#e2e8f0', fontSize: '11.5px', overflowX: 'auto', lineHeight: 1.45 }}
        >
          {sampleJson}
        </pre>
      </div>
    </div>
  );
}
