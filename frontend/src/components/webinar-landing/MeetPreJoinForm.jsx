import React from 'react';
import { ChevronDown } from 'lucide-react';

export const COUNTRY_DDI_LIST = [
  { code: '55', flag: '🇧🇷', name: 'Brasil (+55)' },
  { code: '351', flag: '🇵🇹', name: 'Portugal (+351)' },
  { code: '1', flag: '🇺🇸', name: 'EUA (+1)' },
  { code: '34', flag: '🇪🇸', name: 'Espanha (+34)' },
  { code: '54', flag: '🇦🇷', name: 'Argentina (+54)' },
  { code: '52', flag: '🇲🇽', name: 'México (+52)' },
  { code: '56', flag: '🇨🇱', name: 'Chile (+56)' },
  { code: '57', flag: '🇨🇴', name: 'Colômbia (+57)' },
  { code: '44', flag: '🇬🇧', name: 'Reino Unido (+44)' },
  { code: '49', flag: '🇩🇪', name: 'Alemanha (+49)' },
  { code: '33', flag: '🇫🇷', name: 'França (+33)' },
  { code: '39', flag: '🇮🇹', name: 'Itália (+39)' },
  { code: '81', flag: '🇯🇵', name: 'Japão (+81)' },
];

export default function MeetPreJoinForm({
  name,
  setName,
  phone,
  setPhone,
  email,
  setEmail,
  selectedDdi,
  setSelectedDdi,
  submitting,
  onSubmit,
}) {
  const isButtonEnabled = name.trim().length >= 2 && phone.trim().length >= 4 && email.trim().includes('@');

  return (
    <div className="meet-join-column">
      <h1 className="meet-join-title">Como quer participar?</h1>

      <form onSubmit={onSubmit} className="meet-join-form" data-testid="meet-join-form">
        {/* Campo 1: Nome */}
        <div className="meet-input-wrapper">
          <label className="meet-field-label" htmlFor="meet-name-field">
            Seu nome completo *
          </label>
          <div className="meet-input-box">
            <input
              id="meet-name-field"
              type="text"
              className="meet-name-input"
              placeholder="Ex: João da Silva"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 60))}
              maxLength={60}
              autoFocus
              data-testid="meet-name-input"
              required
            />
          </div>
          <span className="meet-char-counter" data-testid="meet-char-counter">
            {name.length}/60
          </span>
        </div>

        {/* Campo 2: WhatsApp */}
        <div className="meet-input-wrapper">
          <label className="meet-field-label" htmlFor="meet-phone-field">
            WhatsApp com DDD *
          </label>
          <div className="meet-phone-group">
            <select
              className="meet-ddi-select"
              value={selectedDdi}
              onChange={(e) => setSelectedDdi(e.target.value)}
              data-testid="meet-ddi-select"
              aria-label="Código DDI do país"
            >
              {COUNTRY_DDI_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} +{c.code}
                </option>
              ))}
            </select>
            <input
              id="meet-phone-field"
              type="tel"
              className="meet-phone-input"
              placeholder="(11) 99999-8888"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              data-testid="meet-phone-input"
              required
            />
          </div>
        </div>

        {/* Campo 3: E-mail */}
        <div className="meet-input-wrapper">
          <label className="meet-field-label" htmlFor="meet-email-field">
            Seu melhor e-mail *
          </label>
          <div className="meet-input-box">
            <input
              id="meet-email-field"
              type="email"
              className="meet-email-input"
              placeholder="seuemail@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value.trim())}
              data-testid="meet-email-input"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!isButtonEnabled || submitting}
          className={`meet-submit-btn ${isButtonEnabled ? 'enabled' : 'disabled'}`}
          data-testid="meet-submit-btn"
        >
          {submitting ? 'Entrando...' : 'Pedir para participar'}
        </button>

        <button type="button" className="meet-secondary-options-btn">
          <span>Outras formas de participar</span>
          <ChevronDown size={14} />
        </button>
      </form>
    </div>
  );
}
