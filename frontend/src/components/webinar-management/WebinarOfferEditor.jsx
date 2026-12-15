import React, { useState } from 'react';
import { ShoppingBag, Clock, DollarSign, Link2, Sparkles, Tag, MessageCircle, Plus, Trash2 } from 'lucide-react';

export default function WebinarOfferEditor({ offer = {}, onChange }) {
  const [markMin, setMarkMin] = useState('35');
  const [markSec, setMarkSec] = useState('0');
  const [markSpots, setMarkSpots] = useState('5');
  const isEnabled = offer?.enabled !== undefined ? Boolean(offer.enabled) : Boolean(offer?.title?.trim());
  const triggerMin = Math.floor((offer.triggerTime || 0) / 60);
  const triggerSec = (offer.triggerTime || 0) % 60;
  const spotsSchedule = Array.isArray(offer.spotsSchedule) ? offer.spotsSchedule : [];

  const handleFieldChange = (field, value) => {
    onChange({
      ...offer,
      [field]: value,
    });
  };

  const handleTimeChange = (type, val) => {
    const num = parseInt(val, 10) || 0;
    const newTotal = type === 'min' ? num * 60 + triggerSec : triggerMin * 60 + num;
    handleFieldChange('triggerTime', newTotal);
  };

  return (
    <div className="webinar-offer-editor" data-testid="webinar-offer-editor">
      <div className="offer-editor-header">
        <h4>Oferta & Pitch de Vendas Temporizado</h4>
        <p className="section-helper-text">
          Configure o momento exato em que o banner de compra e o botão de checkout serão liberados na tela.
        </p>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            marginTop: '10px',
            padding: '8px 12px',
            borderRadius: '8px',
            background: isEnabled ? '#eef2ff' : '#f8fafc',
            border: `1px solid ${isEnabled ? '#c7d2fe' : '#e2e8f0'}`,
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: 600,
            color: isEnabled ? '#4338ca' : '#475569',
          }}
        >
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => handleFieldChange('enabled', e.target.checked)}
            data-testid="offer-enabled-checkbox"
          />
          <span>Ativar Oferta Especial / Pitch de Vendas nesta transmissão</span>
        </label>
      </div>

      {!isEnabled ? (
        <div
          data-testid="offer-disabled-notice"
          style={{
            padding: '16px',
            borderRadius: '10px',
            background: '#f8fafc',
            border: '1px dashed #cbd5e1',
            color: '#64748b',
            fontSize: '13px',
          }}
        >
          A oferta está desativada. Nenhum banner de venda aparecerá durante esta transmissão até que você ative esta opção acima.
        </div>
      ) : (
      <div className="offer-editor-grid">
        {/* Momento do Pitch */}
        <div className="form-group-card">
          <label className="input-label">
            <Clock size={14} /> Momento do Pitch (Liberar aos)
          </label>
          <div className="time-fields-row">
            <input
              type="number"
              min="0"
              max="300"
              placeholder="00"
              value={triggerMin}
              onChange={(e) => handleTimeChange('min', e.target.value)}
              className="time-input"
              data-testid="offer-trigger-min"
            />
            <span className="time-colon">:</span>
            <input
              type="number"
              min="0"
              max="59"
              placeholder="00"
              value={triggerSec}
              onChange={(e) => handleTimeChange('sec', e.target.value)}
              className="time-input"
              data-testid="offer-trigger-sec"
            />
            <span className="time-unit-label">(Minuto : Segundo)</span>
          </div>
        </div>

        {/* Título da Oferta */}
        <div className="form-group-card">
          <label className="input-label">
            <Tag size={14} /> Título do Produto / Oferta
          </label>
          <input
            type="text"
            placeholder="Ex: Acesso VIP - Método LiveFlow Pro"
            value={offer.title || ''}
            onChange={(e) => handleFieldChange('title', e.target.value)}
            className="text-input"
            data-testid="offer-title-input"
            required
          />
        </div>

        {/* Descrição Curta */}
        <div className="form-group-card full-width">
          <label className="input-label">Chamada / Descrição da Oferta</label>
          <input
            type="text"
            placeholder="Ex: Condição especial com 50% de desconto exclusiva para quem está ao vivo."
            value={offer.description || ''}
            onChange={(e) => handleFieldChange('description', e.target.value)}
            className="text-input"
            data-testid="offer-description-input"
          />
        </div>

        {/* Preço Original */}
        <div className="form-group-card">
          <label className="input-label">Preço Original (Risco)</label>
          <input
            type="text"
            placeholder="Ex: R$ 997,00"
            value={offer.originalPrice || ''}
            onChange={(e) => handleFieldChange('originalPrice', e.target.value)}
            className="text-input"
            data-testid="offer-original-price-input"
          />
        </div>

        {/* Preço Promocional */}
        <div className="form-group-card">
          <label className="input-label">
            <DollarSign size={14} /> Preço Promocional em Destaque
          </label>
          <input
            type="text"
            placeholder="Ex: 12x de R$ 49,90 ou R$ 497 à vista"
            value={offer.promoPrice || ''}
            onChange={(e) => handleFieldChange('promoPrice', e.target.value)}
            className="text-input"
            data-testid="offer-promo-price-input"
            required
          />
        </div>

        {/* Link do Checkout */}
        <div className="form-group-card">
          <label className="input-label">
            <Link2 size={14} /> Link do Checkout (Hotmart, Kiwify, Eduzz, etc.)
          </label>
          <input
            type="url"
            placeholder="https://pay.hotmart.com/..."
            value={offer.checkoutUrl || ''}
            onChange={(e) => handleFieldChange('checkoutUrl', e.target.value)}
            className="text-input"
            data-testid="offer-checkout-url-input"
            required
          />
        </div>

        {/* Texto do Botão de Compra */}
        <div className="form-group-card">
          <label className="input-label">
            <ShoppingBag size={14} /> Texto do Botão de Compra (CTA)
          </label>
          <input
            type="text"
            placeholder="Ex: GARANTIR MINHA VAGA COM DESCONTO"
            value={offer.buttonText || ''}
            onChange={(e) => handleFieldChange('buttonText', e.target.value)}
            className="text-input"
            data-testid="offer-button-text-input"
            required
          />
        </div>

        {/* Vagas Iniciais e Duração da Escassez */}
        <div className="form-group-card">
          <label className="input-label">
            <Sparkles size={14} /> Vagas Iniciais (Escassez Dinâmica)
          </label>
          <input
            type="number"
            min="1"
            max="1000"
            placeholder="15"
            value={offer.initialSpots || 15}
            onChange={(e) => handleFieldChange('initialSpots', parseInt(e.target.value, 10) || 15)}
            className="text-input"
            data-testid="offer-spots-input"
          />
        </div>

        <div className="form-group-card">
          <label className="input-label">
            <Sparkles size={14} /> Vagas Mínimas (Piso — 0 permite esgotar)
          </label>
          <input
            type="number"
            min="0"
            max="1000"
            placeholder="2"
            value={offer.minSpots !== undefined ? offer.minSpots : 2}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              handleFieldChange('minSpots', Number.isNaN(val) ? 0 : Math.max(0, val));
            }}
            className="text-input"
            data-testid="offer-min-spots-input"
          />
        </div>

        <div className="form-group-card full-width">
          <label className="input-label">
            <Clock size={14} /> Marcos de Vagas por Minutagem (Opcional)
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
            <input type="number" min="0" max="360" className="time-input" value={markMin} onChange={(e) => setMarkMin(e.target.value)} data-testid="input-spot-mark-min" />
            <span>:</span>
            <input type="number" min="0" max="59" className="time-input" value={markSec} onChange={(e) => setMarkSec(e.target.value)} data-testid="input-spot-mark-sec" />
            <input
              type="number"
              min="0"
              max="1000"
              className="text-input"
              style={{ width: '130px' }}
              placeholder="Vagas restantes"
              value={markSpots}
              onChange={(e) => setMarkSpots(e.target.value)}
              autoComplete="off"
              data-testid="input-spot-mark-value"
            />
            <button
              type="button"
              onClick={() => {
                const offsetSeconds = Math.max(0, (parseInt(markMin, 10) || 0) * 60 + Math.min(59, parseInt(markSec, 10) || 0));
                const spotsVal = Math.max(0, parseInt(markSpots, 10) || 0);
                const next = [
                  ...spotsSchedule.filter((m) => Number(m.offset_seconds) !== offsetSeconds),
                  { id: `sm-${Date.now()}`, offset_seconds: offsetSeconds, spots: spotsVal },
                ].sort((a, b) => a.offset_seconds - b.offset_seconds);
                handleFieldChange('spotsSchedule', next);
              }}
              data-testid="btn-add-spot-mark"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Plus size={14} /> Adicionar Marco
            </button>
          </div>
          {spotsSchedule.length === 0 ? (
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Modo ativo: <strong>Automático sincronizado com o pitch</strong> (cai gradualmente de {offer.initialSpots || 15} até {offer.minSpots !== undefined ? offer.minSpots : 2} vagas).
            </span>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {spotsSchedule.map((m) => (
                <span key={m.id || m.offset_seconds} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', background: '#eef2ff', border: '1px solid #c7d2fe', fontSize: '12px', fontWeight: 600, color: '#4338ca' }}>
                  <span>{String(Math.floor(m.offset_seconds / 60)).padStart(2, '0')}:{String(m.offset_seconds % 60).padStart(2, '0')} → {m.spots} vagas</span>
                  <button type="button" onClick={() => handleFieldChange('spotsSchedule', spotsSchedule.filter((item) => item !== m))} aria-label="Remover marco" style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="form-group-card">
          <label className="input-label">
            <Clock size={14} /> Duração do Cronômetro (em minutos)
          </label>
          <input
            type="number"
            min="1"
            max="120"
            placeholder="15"
            value={Math.floor((offer.durationSeconds || 900) / 60)}
            onChange={(e) => handleFieldChange('durationSeconds', (parseInt(e.target.value, 10) || 15) * 60)}
            className="text-input"
            data-testid="offer-duration-input"
          />
        </div>

        <div className="form-group-card">
          <label className="input-label">
            <Clock size={14} /> Texto do Cronômetro Regressivo
          </label>
          <input
            type="text"
            placeholder="Ex: Bônus especial expira em"
            value={offer.countdownLabel ?? 'Bônus especial expira em'}
            onChange={(e) => handleFieldChange('countdownLabel', e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="offer-countdown-label-input"
          />
        </div>

        <div className="form-group-card full-width">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={Boolean(offer.hideWhenExpired)}
              onChange={(e) => handleFieldChange('hideWhenExpired', e.target.checked)}
              data-testid="offer-hide-expired-checkbox"
            />
            <span>Bloquear compra quando o cronômetro zerar (esgotar tempo da condição)</span>
          </label>
        </div>

        <div className="form-group-card">
          <label className="input-label">
            <MessageCircle size={14} /> WhatsApp do Suporte (Botão Discreto - Opcional)
          </label>
          <input
            type="text"
            placeholder="Ex: 5511999998888 (com DDI e DDD)"
            value={offer.supportWhatsappNumber || ''}
            onChange={(e) => handleFieldChange('supportWhatsappNumber', e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="offer-whatsapp-number-input"
          />
        </div>

        <div className="form-group-card">
          <label className="input-label">
            <MessageCircle size={14} /> Mensagem Padrão do Suporte (WhatsApp)
          </label>
          <input
            type="text"
            placeholder="Ex: Olá! Estou assistindo à live e tenho uma dúvida sobre a oferta."
            value={offer.supportWhatsappMessage || ''}
            onChange={(e) => handleFieldChange('supportWhatsappMessage', e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="offer-whatsapp-message-input"
          />
        </div>
      </div>
      )}
    </div>
  );
}
