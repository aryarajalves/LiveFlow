import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarEngagementOverlay from './WebinarEngagementOverlay';

describe('WebinarEngagementOverlay (Enquetes, Handouts e Reações)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exibe enquete e material na minutagem correta, registra voto e dispara reação', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'ok',
        poll: {
          id: 'poll-1',
          question: 'Você já vende online?',
          offset_seconds: 30,
          options: [
            { id: 'opt-1', label: 'Sim', votes: 1 },
            { id: 'opt-2', label: 'Ainda não', votes: 0 },
          ],
        },
        total_votes: 1,
      }),
    });
    global.fetch = fetchMock;

    const config = {
      floating_reactions_enabled: true,
      polls: [
        {
          id: 'poll-1',
          question: 'Você já vende online?',
          offset_seconds: 30,
          options: [
            { id: 'opt-1', label: 'Sim', votes: 0 },
            { id: 'opt-2', label: 'Ainda não', votes: 0 },
          ],
        },
      ],
      handouts: [
        { id: 'h-1', title: 'Checklist PDF', url: 'https://exemplo.com/checklist.pdf', offset_seconds: 40 },
      ],
    };

    render(<WebinarEngagementOverlay slug="live-demo" engagementConfig={config} currentTime={45} />);

    expect(screen.getByTestId('active-poll-poll-1')).toBeInTheDocument();
    expect(screen.getByTestId('handouts-spotlight-card')).toBeInTheDocument();
    expect(screen.getByText('Material Complementar da Aula')).toBeInTheDocument();
    expect(screen.getByText('Disponível para download')).toBeInTheDocument();
    expect(screen.getByText('Baixar agora')).toBeInTheDocument();
    expect(screen.getByTestId('handout-download-h-1')).toHaveAttribute('href', 'https://exemplo.com/checklist.pdf');

    fireEvent.click(screen.getByTestId('poll-option-opt-1'));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/webinars/public/live-demo/polls/poll-1/vote',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(await screen.findByText('100% (1)')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-reaction-❤️'));
    expect(screen.getByTestId('floating-reactions-bar')).toBeInTheDocument();
  });

  it('exibe nome do usuário na reação manual e dispara chuva de palmas programada com nomes', async () => {
    vi.useFakeTimers();
    try {
      const config = {
        floating_reactions_enabled: true,
        show_reaction_names: true,
        reaction_bursts: [
          { id: 'burst-1', offset_seconds: 60, emoji: '👏', intensity: 'low', duration_seconds: 3, label: 'Palmas' },
        ],
      };

      render(
        <WebinarEngagementOverlay
          slug="live-palmas"
          engagementConfig={config}
          currentTime={60}
          userName="Aryaraj Alves"
          scriptedMessages={[{ id: '1', author: 'Mariana Silva', isModerator: false }]}
        />
      );

      // Dispara reação manual e verifica nome do usuário
      fireEvent.click(screen.getByTestId('btn-reaction-👏'));
      const pillsAfterManual = screen.getAllByTestId('floating-reaction-pill');
      expect(pillsAfterManual.some((el) => el.textContent.includes('Aryaraj'))).toBe(true);

      // Avança timers para disparar partículas da chuva programada com nome dos espectadores
      await vi.advanceTimersByTimeAsync(600);
      const pillsAfterBurst = screen.getAllByTestId('floating-reaction-pill');
      expect(pillsAfterBurst.some((el) => el.textContent.includes('Mariana'))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
