import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ReactionBurstsSection from './ReactionBurstsSection';

describe('ReactionBurstsSection (Edição de Chuvas de Palmas)', () => {
  it('permite editar emoji, intensidade, duração e rótulo de uma chuva existente', () => {
    const onChangeBursts = vi.fn();
    const initialBursts = [
      { id: 'b-1', offset_seconds: 360, emoji: '🔥', intensity: 'medium', duration_seconds: 7, label: 'Quebra de objeção' },
    ];

    render(<ReactionBurstsSection reactionBursts={initialBursts} onChangeBursts={onChangeBursts} />);

    expect(screen.getByText(/06:00/)).toBeInTheDocument();
    expect(screen.getByText(/Média, 7s/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-edit-burst-b-1'));
    expect(screen.getByTestId('edit-burst-row-b-1')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('edit-burst-emoji'), { target: { value: '👏' } });
    fireEvent.change(screen.getByTestId('edit-burst-intensity'), { target: { value: 'high' } });
    fireEvent.change(screen.getByTestId('edit-burst-duration'), { target: { value: '8' } });
    fireEvent.change(screen.getByTestId('edit-burst-label'), { target: { value: 'Clímax da aula' } });

    fireEvent.click(screen.getByTestId('btn-save-edit-burst'));

    expect(onChangeBursts).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'b-1',
        offset_seconds: 360,
        emoji: '👏',
        intensity: 'high',
        duration_seconds: 8,
        label: 'Clímax da aula',
      }),
    ]);
  });
});
