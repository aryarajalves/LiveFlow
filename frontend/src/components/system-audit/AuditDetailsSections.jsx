import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Copy,
  Check,
  Database,
  ShieldCheck,
  LayoutGrid,
  ExternalLink,
} from 'lucide-react';

function StatusBadge({ status }) {
  if (status === 'ok' || status === 'fast') {
    return <span className="audit-badge audit-badge-ok">OK</span>;
  }
  if (status === 'warning' || status === 'attention') {
    return <span className="audit-badge audit-badge-warn">Aviso</span>;
  }
  return <span className="audit-badge audit-badge-err">Erro</span>;
}

export function UiAuditResultsSection({ uiAudit, addToast }) {
  const [copied, setCopied] = useState(false);
  if (!uiAudit) return null;

  const handleCopyReport = async () => {
    const errorsList = (uiAudit.screens || []).filter((s) => s.status === 'error' || (s.errors && s.errors.length > 0));
    const lines = [
      `=== RELATÓRIO DE AUDITORIA DE TELAS & BOTÕES (LiveFlow) ===`,
      `Telas OK: ${uiAudit.ok_screens}/${uiAudit.total_screens} | Erros: ${uiAudit.error_screens} | Botões testados: ${uiAudit.total_buttons_tested} | Tempo: ${(uiAudit.duration_ms / 1000).toFixed(1)}s`,
      '',
    ];
    if (errorsList.length > 0) {
      lines.push('--- ERROS ENCONTRADOS ---');
      errorsList.forEach((s) => {
        lines.push(`[ERRO] ${s.section}: ${(s.errors || []).join(' ; ')}`);
      });
      lines.push('');
    }
    lines.push('--- DETALHAMENTO POR SEÇÃO ---');
    (uiAudit.screens || []).forEach((s) => {
      lines.push(`- ${s.section}: ${s.status.toUpperCase()} (${s.buttons_tested} botões · ${s.duration_ms} ms)`);
    });

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      addToast('Relatório de telas copiado!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast('Não foi possível copiar o relatório.', 'error');
    }
  };

  return (
    <div className="audit-card" data-testid="ui-audit-results-section">
      <div className="audit-card-header">
        <div className="audit-card-title-row">
          <LayoutGrid size={18} className="text-indigo" />
          <h3>Auditoria de Telas & Botões da Barra Lateral</h3>
        </div>
        <div className="audit-header-actions">
          <span className="audit-meta-text">
            {uiAudit.ok_screens}/{uiAudit.total_screens} telas OK · {uiAudit.total_buttons_tested} botões testados · {(uiAudit.duration_ms / 1000).toFixed(1)}s
          </span>
          <button
            type="button"
            className="audit-btn-secondary"
            data-audit-ignore="true"
            onClick={handleCopyReport}
            data-testid="btn-copy-ui-report"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copiado!' : 'Copiar Relatório'}</span>
          </button>
        </div>
      </div>

      <div className="audit-table-wrap">
        <table className="audit-table">
          <thead>
            <tr>
              <th>Seção (Barra Lateral / Item)</th>
              <th>Botões Testados</th>
              <th>Tempo</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(uiAudit.screens || []).map((sc, idx) => (
              <tr key={`${sc.section}-${idx}`}>
                <td>
                  <div className="audit-screen-name">{sc.section}</div>
                  {sc.errors && sc.errors.length > 0 && (
                    <div className="audit-screen-errors">{sc.errors.join(' · ')}</div>
                  )}
                </td>
                <td>{sc.buttons_tested}</td>
                <td>{sc.duration_ms} ms</td>
                <td><StatusBadge status={sc.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AuditDetailsSections({ audit, addToast, onNavigateEntity }) {
  const [issueFilter, setIssueFilter] = useState('all');
  const [copiedIssues, setCopiedIssues] = useState(false);

  if (!audit) return null;

  const perf = audit.perf_metrics_json || {};
  const modules = perf.modules || [];
  const checklist = perf.checklist || [];
  const integrations = perf.integrations || [];
  const writeSim = perf.write_simulation || { status: 'ok', duration_ms: 0 };
  const uiAudit = perf.ui_audit || null;
  const issues = audit.issues_json || [];

  const filteredIssues = issues.filter((i) => {
    if (issueFilter === 'error') return i.severity === 'error';
    if (issueFilter === 'warning') return i.severity === 'warning';
    return true;
  });

  const handleCopyIssues = async () => {
    if (filteredIssues.length === 0) return;
    const text = filteredIssues
      .map((i, idx) => {
        const entityPart = i.entity_title ? ` | Entidade: ${i.entity_title} (ID: ${i.entity_id || '-'})` : '';
        return `${idx + 1}. [${i.severity.toUpperCase()}] ${i.category} (${i.section}${entityPart})\n   Problema: ${i.message}\n   Como resolver: ${i.recommendation || '-'}`;
      })
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIssues(true);
      addToast('Problemas copiados para a área de transferência!', 'success');
      setTimeout(() => setCopiedIssues(false), 2000);
    } catch {
      addToast('Erro ao copiar problemas.', 'error');
    }
  };

  return (
    <div className="audit-sections-stack">
      {/* KPIs Resumo */}
      <div className="audit-kpi-grid">
        <div className="audit-kpi-card">
          <span className="audit-kpi-label">Status Geral</span>
          <div className="audit-kpi-value-row">
            {audit.status === 'ok' ? (
              <CheckCircle2 size={20} className="text-emerald" />
            ) : audit.status === 'warning' ? (
              <AlertTriangle size={20} className="text-amber" />
            ) : (
              <AlertCircle size={20} className="text-rose" />
            )}
            <strong className="audit-kpi-value">
              {audit.status === 'ok' ? 'Saudável' : audit.status === 'warning' ? 'Avisos' : 'Crítico'}
            </strong>
          </div>
          <span className="audit-kpi-sub">{audit.error_count} erro(s) · {audit.warning_count} aviso(s)</span>
        </div>

        <div className="audit-kpi-card">
          <span className="audit-kpi-label">Velocidade no Banco</span>
          <div className="audit-kpi-value-row">
            <Database size={18} className="text-indigo" />
            <strong className="audit-kpi-value">{audit.avg_db_query_ms} ms</strong>
          </div>
          <span className="audit-kpi-sub">Máx: {audit.max_db_query_ms} ms · {audit.total_sql_queries} queries SQL</span>
        </div>

        <div className="audit-kpi-card">
          <span className="audit-kpi-label">Simulação com Rollback</span>
          <div className="audit-kpi-value-row">
            <ShieldCheck size={18} className="text-emerald" />
            <strong className="audit-kpi-value">
              {writeSim.status === 'ok' ? `OK (${writeSim.duration_ms} ms)` : 'Erro'}
            </strong>
          </div>
          <span className="audit-kpi-sub">Savepoint sem alteração real</span>
        </div>

        <div className="audit-kpi-card">
          <span className="audit-kpi-label">Telas & Botões (UI)</span>
          <div className="audit-kpi-value-row">
            <LayoutGrid size={18} className="text-indigo" />
            <strong className="audit-kpi-value">
              {uiAudit ? `${uiAudit.ok_screens} / ${uiAudit.total_screens}` : 'Não executado'}
            </strong>
          </div>
          <span className="audit-kpi-sub">
            {uiAudit ? `${uiAudit.total_buttons_tested} botões testados` : 'Marque a varredura de UI'}
          </span>
        </div>
      </div>

      {/* Latência por Módulo */}
      <div className="audit-card">
        <div className="audit-card-header">
          <h3>Velocidade de Carregamento por Módulo</h3>
          <span className="audit-meta-text">Tempo total: {audit.duration_ms} ms</span>
        </div>
        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead>
              <tr>
                <th>Módulo</th>
                <th>Registros</th>
                <th>Tempo Banco</th>
                <th>Queries SQL</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {modules.map((m, i) => (
                <tr key={i}>
                  <td><strong>{m.module}</strong></td>
                  <td>{m.items_label}</td>
                  <td>{m.db_ms} ms</td>
                  <td>{m.sql_queries}</td>
                  <td><StatusBadge status={m.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Checklist */}
      <div className="audit-card">
        <div className="audit-card-header">
          <h3>Checklist de Verificações Executadas ({checklist.length})</h3>
        </div>
        <div className="audit-checklist-grid">
          {checklist.map((item) => (
            <div key={item.key} className="audit-checklist-item">
              <div className="audit-checklist-head">
                {item.status === 'ok' ? (
                  <CheckCircle2 size={16} className="text-emerald" />
                ) : item.status === 'warning' ? (
                  <AlertTriangle size={16} className="text-amber" />
                ) : (
                  <AlertCircle size={16} className="text-rose" />
                )}
                <strong>{item.label}</strong>
              </div>
              <span className="audit-checklist-detail">{item.detail}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Integrações */}
      <div className="audit-card">
        <div className="audit-card-header">
          <h3>Saúde das Integrações & Plataforma</h3>
        </div>
        <div className="audit-integrations-grid">
          {integrations.map((integ, idx) => (
            <div key={idx} className="audit-integration-item">
              <div className="audit-integration-top">
                <strong>{integ.name}</strong>
                <StatusBadge status={integ.status} />
              </div>
              <span className="audit-integration-detail">{integ.detail}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Relatório UI */}
      <UiAuditResultsSection uiAudit={uiAudit} addToast={addToast} />

      {/* Problemas Detectados */}
      <div className="audit-card" id="audit-issues-section" data-testid="audit-issues-section">
        <div className="audit-card-header">
          <h3>Problemas Detectados ({filteredIssues.length})</h3>
          <div className="audit-header-actions">
            <div className="audit-filter-pills">
              {[
                { key: 'all', label: 'Todos' },
                { key: 'error', label: 'Erros' },
                { key: 'warning', label: 'Avisos' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  data-audit-ignore="true"
                  className={`audit-filter-pill ${issueFilter === f.key ? 'active' : ''}`}
                  onClick={() => setIssueFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {filteredIssues.length > 0 && (
              <button
                type="button"
                className="audit-btn-secondary"
                data-audit-ignore="true"
                onClick={handleCopyIssues}
                data-testid="btn-copy-issues"
              >
                {copiedIssues ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedIssues ? 'Copiado!' : 'Copiar Problemas'}</span>
              </button>
            )}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <p className="audit-empty-text">Nenhum problema ou aviso encontrado neste filtro.</p>
        ) : (
          <div className="audit-issues-list">
            {filteredIssues.map((issue, idx) => (
              <div key={idx} className={`audit-issue-card ${issue.severity === 'error' ? 'is-error' : 'is-warning'}`}>
                <div className="audit-issue-top">
                  <div className="audit-issue-title">
                    <StatusBadge status={issue.severity} />
                    <strong>{issue.category}</strong>
                    <span className="audit-issue-section">· {issue.section}</span>
                    {issue.entity_title && (
                      <span className="audit-entity-tag">
                        {issue.entity_title} (ID: {issue.entity_id})
                      </span>
                    )}
                  </div>
                  {issue.entity_id && onNavigateEntity && (
                    <button
                      type="button"
                      className="audit-btn-link"
                      data-audit-ignore="true"
                      onClick={() => onNavigateEntity(issue.entity_id)}
                    >
                      <ExternalLink size={13} />
                      <span>Abrir Webinar</span>
                    </button>
                  )}
                </div>
                <p className="audit-issue-msg">{issue.message}</p>
                {issue.recommendation && (
                  <p className="audit-issue-rec"><strong>Como resolver:</strong> {issue.recommendation}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
