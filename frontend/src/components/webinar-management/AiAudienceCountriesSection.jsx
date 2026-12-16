import React from 'react';
import { Globe, Plus, Trash2 } from 'lucide-react';

export const AVAILABLE_AUDIENCE_COUNTRIES = [
  { name: 'Brasil', flag: '🇧🇷', defaultLanguage: 'Português (BR)' },
  { name: 'Portugal', flag: '🇵🇹', defaultLanguage: 'Português (PT)' },
  { name: 'Estados Unidos', flag: '🇺🇸', defaultLanguage: 'Inglês' },
  { name: 'Espanha', flag: '🇪🇸', defaultLanguage: 'Espanhol' },
  { name: 'Argentina', flag: '🇦🇷', defaultLanguage: 'Espanhol' },
  { name: 'México', flag: '🇲🇽', defaultLanguage: 'Espanhol' },
  { name: 'Colômbia', flag: '🇨🇴', defaultLanguage: 'Espanhol' },
  { name: 'Chile', flag: '🇨🇱', defaultLanguage: 'Espanhol' },
  { name: 'Reino Unido', flag: '🇬🇧', defaultLanguage: 'Inglês' },
  { name: 'Canadá', flag: '🇨🇦', defaultLanguage: 'Inglês' },
  { name: 'França', flag: '🇫🇷', defaultLanguage: 'Francês' },
  { name: 'Alemanha', flag: '🇩🇪', defaultLanguage: 'Alemão' },
  { name: 'Itália', flag: '🇮🇹', defaultLanguage: 'Italiano' },
  { name: 'Angola', flag: '🇦🇴', defaultLanguage: 'Português (PT)' },
  { name: 'Moçambique', flag: '🇲🇿', defaultLanguage: 'Português (PT)' },
  { name: 'Japão', flag: '🇯🇵', defaultLanguage: 'Japonês' },
];

export const AVAILABLE_CHAT_LANGUAGES = [
  'Português (BR)',
  'Português (PT)',
  'Espanhol',
  'Inglês',
  'Francês',
  'Alemão',
  'Italiano',
  'Japonês',
];

export function getCountryFlag(countryName) {
  const found = AVAILABLE_AUDIENCE_COUNTRIES.find((c) => c.name === countryName);
  return found ? found.flag : '🌍';
}

export default function AiAudienceCountriesSection({ countries, onChange }) {
  const totalPct = countries.reduce((sum, item) => sum + (Number(item.percentage) || 0), 0);
  const isTotalValid = totalPct === 100;

  const handleAddCountry = () => {
    if (countries.length >= 10) return;
    const usedNames = new Set(countries.map((c) => c.country));
    const nextOption =
      AVAILABLE_AUDIENCE_COUNTRIES.find((c) => !usedNames.has(c.name)) ||
      AVAILABLE_AUDIENCE_COUNTRIES[0];
    const remaining = Math.max(1, 100 - totalPct);
    const nextList = [
      ...countries,
      {
        country: nextOption.name,
        language: nextOption.defaultLanguage,
        percentage: remaining,
      },
    ];
    onChange(nextList);
  };

  const handleUpdateRow = (index, patch) => {
    const nextList = countries.map((row, i) => (i === index ? { ...row, ...patch } : row));
    onChange(nextList);
  };

  const handleCountryChange = (index, newCountryName) => {
    const meta = AVAILABLE_AUDIENCE_COUNTRIES.find((c) => c.name === newCountryName);
    handleUpdateRow(index, {
      country: newCountryName,
      language: meta ? meta.defaultLanguage : countries[index].language,
    });
  };

  const handleRemoveRow = (index) => {
    if (countries.length <= 1) return;
    onChange(countries.filter((_, i) => i !== index));
  };

  const handleAutoDistribute = () => {
    const count = countries.length;
    if (count === 0) return;
    const base = Math.floor(100 / count);
    const remainder = 100 - base * count;
    onChange(
      countries.map((row, idx) => ({
        ...row,
        percentage: base + (idx === 0 ? remainder : 0),
      }))
    );
  };

  return (
    <div
      data-testid="ai-audience-countries-section"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '12px',
        borderRadius: '10px',
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <label className="input-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <Globe size={14} style={{ color: '#4f46e5' }} />
          <span>Origem dos Leads (Países & Idioma)</span>
        </label>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <span
            data-testid="ai-countries-total-pct"
            style={{
              fontSize: '11.5px',
              fontWeight: 700,
              color: isTotalValid ? '#059669' : '#dc2626',
            }}
          >
            Total: {totalPct}% {isTotalValid ? '✓' : '(precisa ser 100%)'}
          </span>
          {!isTotalValid && (
            <button
              type="button"
              onClick={handleAutoDistribute}
              data-testid="btn-auto-distribute-countries"
              style={{
                padding: '3px 8px',
                borderRadius: '6px',
                border: '1px solid #4f46e5',
                background: '#eef2ff',
                color: '#4338ca',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Distribuir 100%
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {countries.map((row, idx) => (
          <div
            key={`${row.country}-${idx}`}
            data-testid={`ai-country-row-${idx}`}
            style={{
              display: 'grid',
              gridTemplateColumns: countries.length > 1 ? '1.15fr 1.1fr 78px 30px' : '1.15fr 1.1fr 78px',
              gap: '6px',
              alignItems: 'center',
            }}
          >
            <select
              value={row.country}
              onChange={(e) => handleCountryChange(idx, e.target.value)}
              className="text-input select-input"
              aria-label={`País ${idx + 1}`}
              data-testid={`select-ai-country-${idx}`}
              style={{ padding: '7px 8px', fontSize: '12.5px' }}
            >
              {AVAILABLE_AUDIENCE_COUNTRIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>

            <select
              value={row.language}
              onChange={(e) => handleUpdateRow(idx, { language: e.target.value })}
              className="text-input select-input"
              aria-label={`Idioma do país ${idx + 1}`}
              data-testid={`select-ai-language-${idx}`}
              style={{ padding: '7px 8px', fontSize: '12.5px' }}
            >
              {AVAILABLE_CHAT_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type="number"
                min="1"
                max="100"
                value={row.percentage}
                onChange={(e) => handleUpdateRow(idx, { percentage: Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0)) })}
                className="text-input"
                aria-label={`Porcentagem do país ${idx + 1}`}
                data-testid={`input-ai-country-pct-${idx}`}
                style={{ padding: '7px 22px 7px 8px', fontSize: '12.5px', width: '100%' }}
              />
              <span style={{ position: 'absolute', right: '8px', fontSize: '11.5px', color: '#64748b', pointerEvents: 'none' }}>%</span>
            </div>

            {countries.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveRow(idx)}
                title="Remover país"
                aria-label={`Remover país ${idx + 1}`}
                data-testid={`btn-remove-ai-country-${idx}`}
                style={{
                  border: '1px solid #fecaca',
                  background: '#fef2f2',
                  color: '#dc2626',
                  borderRadius: '8px',
                  width: '30px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleAddCountry}
        disabled={countries.length >= 10}
        data-testid="btn-add-ai-country"
        style={{
          alignSelf: 'flex-start',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '5px 10px',
          borderRadius: '8px',
          border: '1px dashed #6366f1',
          background: '#ffffff',
          color: '#4f46e5',
          fontSize: '12px',
          fontWeight: 600,
          cursor: countries.length >= 10 ? 'not-allowed' : 'pointer',
        }}
      >
        <Plus size={13} />
        <span>Adicionar País</span>
      </button>
    </div>
  );
}
