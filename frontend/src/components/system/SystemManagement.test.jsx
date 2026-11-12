import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SystemManagement from './SystemManagement';

// Mock dos subcomponentes para isolamento do teste unitário do Hub
vi.mock('../infrastructure/InfrastructureManagement', () => ({
  default: () => <div data-testid="mock-infra-view">Visualização de Infraestrutura</div>,
}));

vi.mock('../AutomatedBackup', () => ({
  default: () => <div data-testid="mock-backup-view">Visualização de Backups</div>,
}));

vi.mock('../LogManagement', () => ({
  default: () => <div data-testid="mock-logs-view">Visualização de Logs</div>,
}));

describe('SystemManagement Hub Component', () => {
  const mockUser = { id: 1, name: 'Super Admin', role: 'superadmin' };

  it('deve renderizar o cabeçalho com ícone, título e as 3 sub-abas do sistema', () => {
    render(<SystemManagement currentUser={mockUser} />);

    expect(screen.getByTestId('system-management-hub')).toBeInTheDocument();
    expect(screen.getByText('Sistema & Infraestrutura')).toBeInTheDocument();
    expect(screen.getByTestId('system-subtab-infrastructure')).toBeInTheDocument();
    expect(screen.getByTestId('system-subtab-backup')).toBeInTheDocument();
    expect(screen.getByTestId('system-subtab-logs')).toBeInTheDocument();
  });

  it('deve iniciar por padrão na sub-aba de Infraestrutura', () => {
    render(<SystemManagement currentUser={mockUser} />);

    expect(screen.getByTestId('system-subtab-infrastructure')).toHaveClass('active');
    expect(screen.getByTestId('mock-infra-view')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-backup-view')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mock-logs-view')).not.toBeInTheDocument();
  });

  it('deve alternar para a sub-aba de Backup em Nuvem e de Logs ao clicar', () => {
    render(<SystemManagement currentUser={mockUser} />);

    // Clica na aba de Backup
    const backupTab = screen.getByTestId('system-subtab-backup');
    fireEvent.click(backupTab);

    expect(backupTab).toHaveClass('active');
    expect(screen.getByTestId('mock-backup-view')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-infra-view')).not.toBeInTheDocument();

    // Clica na aba de Logs
    const logsTab = screen.getByTestId('system-subtab-logs');
    fireEvent.click(logsTab);

    expect(logsTab).toHaveClass('active');
    expect(screen.getByTestId('mock-logs-view')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-backup-view')).not.toBeInTheDocument();
  });

  it('deve respeitar initialSubtab quando fornecido', () => {
    render(<SystemManagement currentUser={mockUser} initialSubtab="backup" />);

    expect(screen.getByTestId('system-subtab-backup')).toHaveClass('active');
    expect(screen.getByTestId('mock-backup-view')).toBeInTheDocument();
  });
});
