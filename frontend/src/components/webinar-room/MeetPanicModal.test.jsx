import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetPanicModal from './MeetPanicModal';

describe('MeetPanicModal (Botão de Pânico)', () => {
  it('não fecha ao clicar no backdrop, fecha via Cancelar e dispara sala reserva', () => {
    const onClose = vi.fn();
    const onTriggerPanic = vi.fn();

    render(<MeetPanicModal isOpen={true} slug="meet-vip" onClose={onClose} onTriggerPanic={onTriggerPanic} />);

    expect(screen.getByTestId('meet-panic-modal')).toBeInTheDocument();

    // Não fecha ao clicar fora (backdrop)
    fireEvent.click(screen.getByTestId('meet-panic-backdrop'));
    expect(onClose).not.toHaveBeenCalled();

    // Dispara sala reserva
    fireEvent.click(screen.getByTestId('btn-confirm-panic'));
    expect(onTriggerPanic).toHaveBeenCalledWith(
      expect.objectContaining({
        targetUrl: expect.stringContaining('/live?slug=meet-vip-reserva-'),
      })
    );

    // Fecha via botão Cancelar
    fireEvent.click(screen.getByTestId('btn-cancel-panic'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
