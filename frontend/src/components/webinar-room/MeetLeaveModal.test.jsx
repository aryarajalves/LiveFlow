import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetLeaveModal from './MeetLeaveModal';

describe('MeetLeaveModal - Opções de Saída do Super Admin', () => {
  it('não deve renderizar quando isOpen for false', () => {
    render(
      <MeetLeaveModal
        isOpen={false}
        remotePeersCount={1}
        onCancel={vi.fn()}
        onLeaveAlone={vi.fn()}
        onEndForAll={vi.fn()}
      />
    );
    expect(screen.queryByTestId('meet-leave-modal')).toBeNull();
  });

  it('deve exibir opções de Sair sozinho, Encerrar para todos e Cancelar sem fechar ao clicar no backdrop', () => {
    const onCancel = vi.fn();
    const onLeaveAlone = vi.fn();
    const onEndForAll = vi.fn();

    render(
      <MeetLeaveModal
        isOpen={true}
        remotePeersCount={2}
        onCancel={onCancel}
        onLeaveAlone={onLeaveAlone}
        onEndForAll={onEndForAll}
      />
    );

    const modalCard = screen.getByTestId('meet-leave-modal');
    expect(modalCard).toBeInTheDocument();
    expect(modalCard.className).toContain('meet-modal-card');

    // Clicar no backdrop NÃO deve fechar
    fireEvent.click(screen.getByTestId('meet-leave-modal-backdrop'));
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('btn-leave-alone'));
    expect(onLeaveAlone).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('btn-end-for-all'));
    expect(onEndForAll).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('btn-cancel-leave-modal'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('deve permitir escolher um Admin para passar o Super Admin antes de sair', () => {
    const onTransferAndLeave = vi.fn();
    const peers = [
      { id: 'p-1', name: 'Convidado Comum', isAdmin: false },
      { id: 'p-2', name: 'Carlos Admin', isAdmin: true },
      { id: 'p-3', name: 'Ana Admin', isAdmin: true },
    ];

    render(
      <MeetLeaveModal
        isOpen={true}
        remotePeersCount={3}
        remotePeers={peers}
        onCancel={vi.fn()}
        onLeaveAlone={vi.fn()}
        onTransferAndLeave={onTransferAndLeave}
        onEndForAll={vi.fn()}
      />
    );

    const select = screen.getByTestId('select-next-superadmin');
    expect(select).toHaveValue('p-2');
    fireEvent.change(select, { target: { value: 'p-3' } });
    fireEvent.click(screen.getByTestId('btn-transfer-and-leave'));

    expect(onTransferAndLeave).toHaveBeenCalledWith('p-3', 'Ana Admin');
  });
});
