import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import './system-audit-modals.css';

function formatElapsed(ms) {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}.${tenths}`;
}

export default function AuditProgressModal({ isOpen, step = 1, screens = [] }) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setElapsedMs(0);
      return undefined;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const progressPct = step === 1 ? 33 : step === 2 ? 68 : 95;
  const stepLabel =
    step === 1
      ? '1/3 · Auditando Backend, SQL e Integrações...'
      : step === 2
        ? '2/3 · Varrendo Telas e Botões em Segundo Plano...'
        : '3/3 · Salvando e Consolidando Relatório...';

  return (
    <div className="audit-modal-backdrop" role="dialog" aria-modal="true" data-testid="audit-progress-modal">
      <div className="audit-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="audit-modal-header">
          <div className="audit-modal-title-wrap">
            <Activity size={20} className="audit-spin-icon" />
            <div>
              <h3 className="audit-modal-title">Auditoria em Andamento</h3>
              <p className="audit-modal-subtitle">{stepLabel}</p>
            </div>
          </div>
          <div className="audit-timer-pill" data-testid="audit-progress-timer">
            <Clock size={14} />
            <span>{formatElapsed(elapsedMs)}</span>
          </div>
        </div>

        <div className="audit-progress-track">
          <div className="audit-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="audit-progress-list">
          {screens.length === 0 ? (
            <div className="audit-progress-empty">
              Aguardando conclusão da etapa atual...
            </div>
          ) : (
            screens.map((sc, idx) => (
              <div key={`${sc.section}-${idx}`} className="audit-progress-row">
                <span className="audit-progress-name">
                  {sc.status === 'ok' ? (
                    <CheckCircle2 size={15} className="text-emerald" />
                  ) : (
                    <AlertCircle size={15} className="text-rose" />
                  )}
                  {sc.section}
                </span>
                <span className="audit-progress-meta">
                  {sc.buttons_tested} botões · {sc.duration_ms} ms
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
