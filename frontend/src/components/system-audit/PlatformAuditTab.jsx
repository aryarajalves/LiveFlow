import React, { useState, useEffect, useCallback } from 'react';
import { Activity, Play } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  runSystemAuditApi,
  attachUiAuditApi,
  getAuditHistoryApi,
  deleteAuditHistoryApi,
} from './systemAuditApi';
import { runBackgroundUiAudit } from './uiAuditRunner';
import AuditProgressModal from './AuditProgressModal';
import { AuditDetailsSections } from './AuditDetailsSections';
import AuditHistorySection from './AuditHistorySection';
import AuditDeleteConfirmModal from './AuditDeleteConfirmModal';
import './system-audit.css';

export default function PlatformAuditTab({ onNavigateEntity }) {
  const { addToast } = useToast();
  const [checkIntegrations, setCheckIntegrations] = useState(true);
  const [simulateWrite, setSimulateWrite] = useState(true);
  const [runUiAudit, setRunUiAudit] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [progressStep, setProgressStep] = useState(1);
  const [progressScreens, setProgressScreens] = useState([]);

  const [historyData, setHistoryData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [selectedAudit, setSelectedAudit] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadHistory = useCallback(async (page = 1) => {
    try {
      const res = await getAuditHistoryApi(page, 10);
      setHistoryData(res);
      setSelectedAudit((prev) => prev || (res.items && res.items[0]) || null);
    } catch (err) {
      addToast(err.message || 'Erro ao carregar histórico de auditoria.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadHistory(1);
  }, [loadHistory]);

  const handleRunAudit = async () => {
    setIsRunning(true);
    setProgressStep(1);
    setProgressScreens([]);
    try {
      let result = await runSystemAuditApi({ simulateWrite, checkIntegrations });
      if (runUiAudit) {
        setProgressStep(2);
        const uiReport = await runBackgroundUiAudit({
          onProgress: (screensSnapshot) => setProgressScreens(screensSnapshot),
        });
        setProgressStep(3);
        result = await attachUiAuditApi(result.id, uiReport);
      }
      setSelectedAudit(result);
      await loadHistory(1);
      addToast('Auditoria da plataforma concluída!', result.error_count > 0 ? 'warning' : 'success');
      if (result.error_count > 0) {
        setTimeout(() => {
          document.getElementById('audit-issues-section')?.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      }
    } catch (err) {
      addToast(err.message || 'Falha ao executar auditoria.', 'error');
    } finally {
      setIsRunning(false);
    }
  };

  const handleConfirmDelete = async (auditId) => {
    setIsDeleting(true);
    try {
      await deleteAuditHistoryApi(auditId);
      addToast('Registro de auditoria excluído.', 'success');
      if (selectedAudit?.id === auditId) setSelectedAudit(null);
      setDeleteTarget(null);
      await loadHistory(historyData.page || 1);
    } catch (err) {
      addToast(err.message || 'Erro ao excluir auditoria.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="audit-tab-container" data-testid="platform-audit-tab">
      <div className="audit-hero-card">
        <div className="audit-hero-top">
          <div className="audit-hero-title-wrap">
            <Activity size={22} className="text-emerald" />
            <div>
              <h2 className="audit-hero-title">Auditoria de Integridade & Velocidade</h2>
              <p className="audit-hero-subtitle">
                Verifica endpoints, latência SQL, integrações, simulação com rollback e varredura dinâmica de telas e botões.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="audit-btn-primary"
            data-audit-ignore="true"
            disabled={isRunning}
            onClick={handleRunAudit}
            data-testid="btn-run-platform-audit"
          >
            <Play size={15} />
            <span>{isRunning ? 'Auditando...' : 'Executar Auditoria Agora'}</span>
          </button>
        </div>

        <div className="audit-options-row">
          <label className="audit-checkbox-label">
            <input type="checkbox" checked={checkIntegrations} onChange={(e) => setCheckIntegrations(e.target.checked)} />
            <span>Testar integrações (Banco, B2/S3, Brevo, LiveKit)</span>
          </label>
          <label className="audit-checkbox-label">
            <input type="checkbox" checked={simulateWrite} onChange={(e) => setSimulateWrite(e.target.checked)} />
            <span>Simular escrita no banco (Savepoint + Rollback)</span>
          </label>
          <label className="audit-checkbox-label">
            <input type="checkbox" checked={runUiAudit} onChange={(e) => setRunUiAudit(e.target.checked)} />
            <span>Testar telas e botões da barra lateral</span>
          </label>
        </div>
      </div>

      <AuditDetailsSections
        audit={selectedAudit}
        addToast={addToast}
        onNavigateEntity={onNavigateEntity}
      />

      <AuditHistorySection
        items={historyData.items || []}
        page={historyData.page || 1}
        totalPages={historyData.total_pages || 1}
        selectedAuditId={selectedAudit?.id}
        onSelectAudit={(item) => setSelectedAudit(item)}
        onPageChange={(p) => loadHistory(p)}
        onRequestDelete={(item) => setDeleteTarget(item)}
      />

      <AuditProgressModal isOpen={isRunning} step={progressStep} screens={progressScreens} />

      <AuditDeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        auditItem={deleteTarget}
        isDeleting={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
