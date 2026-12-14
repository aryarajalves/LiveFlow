import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isSafeButtonToClick } from './uiAuditRunner';
import PlatformAuditTab from './PlatformAuditTab';
import SystemManagement from '../system/SystemManagement';
import * as api from './systemAuditApi';
import * as runner from './uiAuditRunner';

vi.mock('../../context/ToastContext', () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));

vi.mock('../infrastructure/InfrastructureManagement', () => ({
  default: () => <div>Infra Mock</div>,
}));
vi.mock('../AutomatedBackup', () => ({
  default: () => <div>Backup Mock</div>,
}));
vi.mock('../LogManagement', () => ({
  default: () => <div>Logs Mock</div>,
}));

describe('isSafeButtonToClick', () => {
  it('bloqueia botões destrutivos, submit, disabled e data-audit-ignore', () => {
    const mkBtn = (text, attrs = {}) => {
      const btn = document.createElement('button');
      btn.textContent = text;
      Object.entries(attrs).forEach(([k, v]) => btn.setAttribute(k, v));
      return btn;
    };

    expect(isSafeButtonToClick(mkBtn('Excluir Usuário'))).toBe(false);
    expect(isSafeButtonToClick(mkBtn('Salvar Alterações'))).toBe(false);
    expect(isSafeButtonToClick(mkBtn('Enviar', { type: 'submit' }))).toBe(false);
    expect(isSafeButtonToClick(mkBtn('Voltar', { 'data-audit-ignore': 'true' }))).toBe(false);
    const disabledBtn = mkBtn('Filtrar');
    disabledBtn.disabled = true;
    expect(isSafeButtonToClick(disabledBtn)).toBe(false);

    expect(isSafeButtonToClick(mkBtn('Aba Chat Geral', { role: 'tab' }))).toBe(true);
    expect(isSafeButtonToClick(mkBtn('Todos'))).toBe(true);
  });
});

describe('PlatformAuditTab & SystemManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue() },
    });
  });

  it('exibe a aba Auditoria da Plataforma à direita de Gerenciamento de Logs', () => {
    vi.spyOn(api, 'getAuditHistoryApi').mockResolvedValue({ items: [], total: 0, page: 1, total_pages: 1 });
    render(<SystemManagement currentUser={{ role: 'superadmin' }} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Infraestrutura & Recursos',
      'Backup em Nuvem',
      'Gerenciamento de Logs',
      'Auditoria da Plataforma',
    ]);
    fireEvent.click(screen.getByTestId('system-subtab-audit'));
    expect(screen.getByTestId('platform-audit-tab')).toBeInTheDocument();
  });

  it('abre modal com cronômetro durante auditoria, fecha ao concluir e permite copiar relatório', async () => {
    const baseAudit = {
      id: 10,
      status: 'warning',
      duration_ms: 120,
      error_count: 0,
      warning_count: 1,
      avg_db_query_ms: 4.5,
      max_db_query_ms: 10.2,
      total_sql_queries: 5,
      issues_json: [
        { severity: 'warning', category: 'Integrações', section: 'B2', message: 'B2 ausente', recommendation: 'Configurar B2' },
      ],
      perf_metrics_json: {
        modules: [{ module: 'Webinars', items_label: '2 webinars', db_ms: 4.5, sql_queries: 2, status: 'fast' }],
        integrations: [{ name: 'Banco', status: 'ok', detail: 'OK' }],
        checklist: [{ key: 'sql', label: 'SQL', status: 'ok', detail: 'OK' }],
        write_simulation: { status: 'ok', duration_ms: 1.5 },
        ui_audit: null,
      },
      created_at: new Date().toISOString(),
    };
    const finalAudit = {
      ...baseAudit,
      perf_metrics_json: {
        ...baseAudit.perf_metrics_json,
        ui_audit: {
          total_screens: 1,
          ok_screens: 1,
          error_screens: 0,
          total_buttons_tested: 5,
          duration_ms: 300,
          screens: [{ section: 'Webinars', status: 'ok', buttons_tested: 5, duration_ms: 300, errors: [] }],
        },
      },
    };

    vi.spyOn(api, 'getAuditHistoryApi').mockResolvedValue({ items: [finalAudit], total: 1, page: 1, total_pages: 1 });
    vi.spyOn(api, 'runSystemAuditApi').mockResolvedValue(baseAudit);
    vi.spyOn(runner, 'runBackgroundUiAudit').mockImplementation(async ({ onProgress }) => {
      onProgress([{ section: 'Webinars', status: 'ok', buttons_tested: 5, duration_ms: 300 }]);
      return finalAudit.perf_metrics_json.ui_audit;
    });
    vi.spyOn(api, 'attachUiAuditApi').mockResolvedValue(finalAudit);

    render(<PlatformAuditTab />);
    await waitFor(() => expect(api.getAuditHistoryApi).toHaveBeenCalled());

    fireEvent.click(screen.getByTestId('btn-run-platform-audit'));
    await waitFor(() => expect(api.attachUiAuditApi).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('audit-progress-modal')).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-copy-ui-report'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
  });
});
