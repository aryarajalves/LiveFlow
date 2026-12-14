import React, { useState, useEffect } from 'react';
import { Server, Database, Terminal, Sliders, Activity } from 'lucide-react';
import InfrastructureManagement from '../infrastructure/InfrastructureManagement';
import AutomatedBackup from '../AutomatedBackup';
import LogManagement from '../LogManagement';
import PlatformAuditTab from '../system-audit/PlatformAuditTab';
import './system-management.css';

export default function SystemManagement({ currentUser, initialSubtab = 'infrastructure', onNavigateTab }) {
  const [activeSubtab, setActiveSubtab] = useState(initialSubtab);

  useEffect(() => {
    if (initialSubtab && ['infrastructure', 'backup', 'logs', 'audit'].includes(initialSubtab)) {
      setActiveSubtab(initialSubtab);
    }
  }, [initialSubtab]);

  return (
    <div className="system-hub-page" data-testid="system-management-hub">
      {/* Barra de Sub-abas Superiores */}
      <div className="system-hub-header">
        <div className="system-hub-title-box">
          <div className="system-hub-icon-wrapper">
            <Sliders size={22} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="system-hub-title">Sistema & Infraestrutura</h1>
            <p className="system-hub-subtitle">
              Métricas de hardware, backups em nuvem e monitoramento de logs em tempo real.
            </p>
          </div>
        </div>

        {/* Seletor de Abas */}
        <div className="system-tabs-bar" role="tablist" aria-label="Abas do Sistema">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubtab === 'infrastructure'}
            className={`system-tab-btn ${activeSubtab === 'infrastructure' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('infrastructure')}
            data-testid="system-subtab-infrastructure"
          >
            <Server size={16} />
            <span>Infraestrutura & Recursos</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubtab === 'backup'}
            className={`system-tab-btn ${activeSubtab === 'backup' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('backup')}
            data-testid="system-subtab-backup"
          >
            <Database size={16} />
            <span>Backup em Nuvem</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubtab === 'logs'}
            className={`system-tab-btn ${activeSubtab === 'logs' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('logs')}
            data-testid="system-subtab-logs"
          >
            <Terminal size={16} />
            <span>Gerenciamento de Logs</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubtab === 'audit'}
            className={`system-tab-btn ${activeSubtab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('audit')}
            data-testid="system-subtab-audit"
          >
            <Activity size={16} />
            <span>Auditoria da Plataforma</span>
          </button>
        </div>
      </div>

      {/* Conteúdo da Sub-aba Ativa */}
      <div className="system-hub-content" data-testid="system-hub-content">
        {activeSubtab === 'infrastructure' && (
          <InfrastructureManagement currentUser={currentUser} />
        )}
        {activeSubtab === 'backup' && (
          <AutomatedBackup currentUser={currentUser} />
        )}
        {activeSubtab === 'logs' && (
          <LogManagement currentUser={currentUser} />
        )}
        {activeSubtab === 'audit' && (
          <PlatformAuditTab
            onNavigateEntity={onNavigateTab ? () => onNavigateTab('webinars') : undefined}
          />
        )}
      </div>
    </div>
  );
}
