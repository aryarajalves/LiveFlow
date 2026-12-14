import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarReplayRoom from './WebinarReplayRoom';

describe('WebinarReplayRoom (Sala de Replay)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza replay ativo com badge REPLAY e cronômetro de expiração', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        slug: 'live-teste',
        title: 'Aula Gravada VIP',
        video_url: 'https://cdn.exemplo.com/video.mp4',
        is_expired: false,
        remaining_seconds: 3665,
        offer: null,
        engagement_config: null,
      }),
    });

    render(<WebinarReplayRoom slug="live-teste" />);

    expect(await screen.findByTestId('webinar-replay-room')).toBeInTheDocument();
    expect(screen.getByText('Aula Gravada VIP')).toBeInTheDocument();
    expect(screen.getByTestId('replay-countdown-badge')).toHaveTextContent('Expira em 01:01:05');
  });

  it('exibe tela de replay expirado quando is_expired for true', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        slug: 'live-teste',
        title: 'Aula Gravada VIP',
        is_expired: true,
        remaining_seconds: 0,
      }),
    });

    render(<WebinarReplayRoom slug="live-teste" />);

    expect(await screen.findByTestId('replay-expired-screen')).toBeInTheDocument();
    expect(screen.getByText('Replay Expirado')).toBeInTheDocument();
  });
});
