import React from 'react';
import { ShieldAlert } from 'lucide-react';

const WEEKDAYS = [
  { key: 0, label: 'Dom' },
  { key: 1, label: 'Seg' },
  { key: 2, label: 'Ter' },
  { key: 3, label: 'Qua' },
  { key: 4, label: 'Qui' },
  { key: 5, label: 'Sex' },
  { key: 6, label: 'Sáb' },
];

export default function SessionAccessRulesSection({ rules, onChange }) {
  const data = rules || {
    block_reentry: false,
    allowed_days: [],
    start_hour: '',
    end_hour: '',
    blocked_message: '',
  };

  const allowedDays = Array.isArray(data.allowed_days) ? data.allowed_days : [];

  const update = (patch) => {
    if (onChange) onChange({ ...data, ...patch });
  };

  const toggleDay = (dayKey) => {
    const next = allowedDays.includes(dayKey)
      ? allowedDays.filter((d) => d !== dayKey)
      : [...allowedDays, dayKey].sort((a, b) => a - b);
    update({ allowed_days: next });
  };

  return (
    <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ShieldAlert size={17} style={{ color: '#4f46e5' }} />
        <strong style={{ fontSize: '14px', color: '#0f172a' }}>Bloqueio de Reentrada & Controle por Sessão</strong>
      </div>

      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={Boolean(data.block_reentry)}
          onChange={(e) => update({ block_reentry: e.target.checked })}
          data-testid="checkbox-block-reentry"
        />
        <span>Bloquear reentrada (máximo 1 acesso por e-mail ou WhatsApp nesta live)</span>
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span className="input-label" style={{ marginBottom: 0 }}>Dias da semana permitidos (deixe vazio para liberar todos os dias)</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {WEEKDAYS.map((day) => {
            const active = allowedDays.includes(day.key);
            return (
              <button
                key={day.key}
                type="button"
                onClick={() => toggleDay(day.key)}
                data-testid={`btn-access-day-${day.key}`}
                style={{
                  padding: '5px 11px',
                  borderRadius: '8px',
                  border: `1px solid ${active ? '#4f46e5' : '#cbd5e1'}`,
                  background: active ? '#4f46e5' : '#ffffff',
                  color: active ? '#ffffff' : '#475569',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '150px 150px minmax(0, 1fr)', gap: '10px', alignItems: 'end' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="input-label">Horário inicial (BRT)</label>
          <input
            type="time"
            className="text-input"
            value={data.start_hour || ''}
            onChange={(e) => update({ start_hour: e.target.value })}
            data-testid="input-access-start-hour"
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="input-label">Horário final (BRT)</label>
          <input
            type="time"
            className="text-input"
            value={data.end_hour || ''}
            onChange={(e) => update({ end_hour: e.target.value })}
            data-testid="input-access-end-hour"
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="input-label">Mensagem de bloqueio (opcional)</label>
          <input
            type="text"
            name="session_access_blocked_message"
            className="text-input"
            placeholder="Ex: Acesso liberado apenas de segunda a sexta, das 08h às 22h."
            value={data.blocked_message || ''}
            onChange={(e) => update({ blocked_message: e.target.value })}
            autoComplete="off"
            data-testid="input-access-blocked-message"
          />
        </div>
      </div>
    </div>
  );
}
