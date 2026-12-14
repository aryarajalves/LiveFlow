import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import MeetDurationBadge, { formatMeetingDuration } from './MeetDurationBadge';

describe('MeetDurationBadge - Cronômetro da Reunião', () => {
  it('deve formatar corretamente em MM:SS e HH:MM:SS', () => {
    expect(formatMeetingDuration(0)).toBe('00:00');
    expect(formatMeetingDuration(65)).toBe('01:05');
    expect(formatMeetingDuration(3661)).toBe('01:01:01');
  });

  it('deve exibir o tempo decorrido sincronizado e permitir ocultar/mostrar ao clicar', () => {
    const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
    render(<MeetDurationBadge startedAt={tenMinutesAgo} />);

    const toggleBtn = screen.getByTestId('meeting-duration-toggle');
    const valueEl = screen.getByTestId('meeting-duration-value');
    expect(valueEl.textContent).toMatch(/^10:0[0-2]$/);

    // Oculta o tempo
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId('meeting-duration-value')).toBeNull();
    expect(toggleBtn).toHaveTextContent('Tempo');

    // Mostra novamente
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId('meeting-duration-value')).toBeInTheDocument();
  });
});
