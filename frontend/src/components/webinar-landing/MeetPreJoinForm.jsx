import React from 'react';
import { ChevronDown, Camera, Trash2 } from 'lucide-react';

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
  avatarUrl = '',
  onAvatarFileChange,
  onRemoveAvatar,
  submitting,
  onSubmit,
}) {
  const isButtonEnabled = name.trim().length >= 2 && phone.trim().length >= 4 && email.trim().includes('@');

  return (
    <div className="meet-join-column">
      <h1 className="meet-join-title">Como quer participar?</h1>

      <form onSubmit={onSubmit} className="meet-join-form" data-testid="meet-join-form">
        {/* Foto / Logo do Usuário (exibida quando a câmera estiver desligada) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            marginBottom: '6px',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              overflow: 'hidden',
              background: '#e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt="Foto do usuário"
                data-testid="meet-form-avatar-preview"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <Camera size={18} color="#64748b" />
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#1e293b' }}>
              Sua foto ou logo (opcional)
            </div>
            <div style={{ fontSize: '11.5px', color: '#64748b' }}>
              Aparece quando sua câmera estiver desligada
            </div>
          </div>
          <label
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              background: '#1a73e8',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {avatarUrl ? 'Trocar' : 'Subir foto'}
            <input
              type="file"
              accept="image/*"
              data-testid="input-meet-avatar"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && onAvatarFileChange) onAvatarFileChange(file);
                e.target.value = '';
              }}
            />
          </label>
          {avatarUrl && onRemoveAvatar && (
            <button
              type="button"
              onClick={onRemoveAvatar}
              data-testid="btn-remove-meet-avatar"
              title="Remover foto"
              style={{
                padding: '6px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#ef4444',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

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
