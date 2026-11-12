import React from 'react';
import { ShoppingBag, Clock, DollarSign, Link2, Sparkles, Tag } from 'lucide-react';

export default function WebinarOfferEditor({ offer = {}, onChange }) {
  const triggerMin = Math.floor((offer.triggerTime || 0) / 60);
  const triggerSec = (offer.triggerTime || 0) % 60;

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
      </div>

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
      </div>
    </div>
  );
}
