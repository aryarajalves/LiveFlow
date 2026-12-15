import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WebinarModal from './WebinarModal';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarModal Component', () => {
  const mockWebinar = {
    id: 1,
    title: 'Webinar de Teste',
    slug: 'teste-live',
    scheduleType: 'just_in_time',
    videoUrl: 'https://cdn.plyr.io/static/demo/View_From_A_Blue_Moon_Trailer-576p.mp4',
    durationMinutes: 45,
    baseViewers: 300,
    status: 'active',
  };

  it('deve alternar entre todas as abas, incluindo a aba de Inscritos / Leads', async () => {
    const handleClose = vi.fn();
    const handleSave = vi.fn();

    render(
      <WebinarModal
        isOpen={true}
        initialData={mockWebinar}
        onClose={handleClose}
        onSave={handleSave}
      />
    );

    // Começa na aba Geral
    expect(screen.getByTestId('pane-general')).toBeInTheDocument();

    // Navega para aba Página de Inscrição
    fireEvent.click(screen.getByTestId('tab-landing-settings'));
    expect(screen.getByTestId('pane-landing')).toBeInTheDocument();

    // Navega para aba Roteiro do Chat
    fireEvent.click(screen.getByTestId('tab-chat-settings'));
    expect(screen.getByTestId('pane-chat')).toBeInTheDocument();

    // Oferta & Pitch, Inscritos / Leads e Retenção & Funil ficam dentro de "Mais configurações" para não cortar à direita
    expect(screen.queryByTestId('tab-offer-settings')).not.toBeInTheDocument();
    expect(screen.getByTestId('btn-more-tabs')).toHaveTextContent('Mais configurações');
    fireEvent.click(screen.getByTestId('btn-more-tabs'));
    expect(screen.getByTestId('more-tabs-dropdown')).toBeInTheDocument();

    // Navega para aba Oferta & Pitch pelo menu Mais configurações
    fireEvent.click(screen.getByTestId('tab-offer-settings'));
    expect(screen.getByTestId('pane-offer')).toBeInTheDocument();

    // Navega para a aba Inscritos / Leads pelo menu Mais configurações
    fireEvent.click(screen.getByTestId('btn-more-tabs'));
    fireEvent.click(screen.getByTestId('tab-attendees-settings'));
    expect(screen.getByTestId('pane-attendees')).toBeInTheDocument();

    // Abre Retenção & Funil pelo menu Mais opções
    const origFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ summary: {}, curve_points: [], pins: [], leads: { items: [], total: 0, page: 1, total_pages: 1 } }) });
    try {
      fireEvent.click(screen.getByTestId('btn-more-tabs'));
      fireEvent.click(screen.getByTestId('tab-retention-settings'));
      expect(await screen.findByTestId('pane-retention')).toBeInTheDocument();
    } finally {
      global.fetch = origFetch;
    }
  });

  it('deve alternar para Reunião ao Vivo (LiveFlow Meet) e exibir a caixa informativa da sala automática', () => {
    const handleClose = vi.fn();
    const handleSave = vi.fn();

    render(
      <WebinarModal
        isOpen={true}
        initialData={mockWebinar}
        onClose={handleClose}
        onSave={handleSave}
      />
    );

    const typeSelect = screen.getByTestId('select-transmission-type');
    expect(typeSelect).toHaveValue('recorded');
    expect(screen.getByTestId('input-webinar-videourl')).toBeInTheDocument();

    // Muda para LiveFlow Meet
    fireEvent.change(typeSelect, { target: { value: 'live_meeting' } });

    expect(screen.getByTestId('auto-meet-info-box')).toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-videourl')).not.toBeInTheDocument();
    expect(screen.getByText(/Sala de Reunião Criada Automaticamente/i)).toBeInTheDocument();

    // Em reunião ao vivo, as abas de Roteiro do Chat e Oferta & Pitch são desativadas/ocultadas
    expect(screen.queryByTestId('tab-chat-settings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tab-offer-settings')).not.toBeInTheDocument();
    expect(screen.getByTestId('tab-general-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-landing-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-attendees-settings')).toBeInTheDocument();

    // Em reunião ao vivo, Duração Total e Audiência Inicial não são exibidos
    expect(screen.queryByTestId('input-webinar-duration')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-viewers')).not.toBeInTheDocument();
    expect(screen.getByTestId('select-webinar-status')).toBeInTheDocument();
  });

  it('ao inicializar com Reunião ao Vivo, não deve renderizar abas de chat e oferta nem duração/audiência', () => {
    const handleClose = vi.fn();
    const handleSave = vi.fn();

    render(
      <ToastProvider>
        <WebinarModal
          isOpen={true}
          initialData={{ ...mockWebinar, transmissionType: 'live_meeting' }}
          onClose={handleClose}
          onSave={handleSave}
        />
      </ToastProvider>
    );

    expect(screen.queryByTestId('tab-chat-settings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tab-offer-settings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-duration')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-viewers')).not.toBeInTheDocument();
    expect(screen.getByTestId('select-webinar-status')).toBeInTheDocument();
    expect(screen.getByTestId('tab-general-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-landing-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-attendees-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-recordings-settings')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tab-recordings-settings'));
    expect(screen.getByTestId('pane-recordings')).toBeInTheDocument();
  });

  it('deve exibir popup centralizado durante a transcrição e fechar apenas por botão/ESC ou ao concluir', async () => {
    let resolveFetch;
    const originalFetch = global.fetch;
    global.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    try {
      render(
        <ToastProvider>
          <WebinarModal
            isOpen={true}
            initialData={mockWebinar}
            onClose={vi.fn()}
            onSave={vi.fn()}
          />
        </ToastProvider>
      );

      fireEvent.click(screen.getByTestId('btn-transcribe-video-ai'));

      const modal = await screen.findByTestId('video-transcribing-modal');
      expect(modal).toBeInTheDocument();
      expect(screen.getByText(/Transcrevendo Vídeo com IA/i)).toBeInTheDocument();

      // Não deve fechar ao clicar fora (no backdrop)
      fireEvent.click(screen.getByTestId('video-transcribing-backdrop'));
      expect(screen.getByTestId('video-transcribing-modal')).toBeInTheDocument();

      // Conclui a transcrição simulada e fecha o popup automaticamente
      resolveFetch({
        ok: true,
        json: async () => ({
          segments: [{ start: 0, end: 5, text: 'Olá pessoal, sejam bem-vindos!' }],
        }),
      });

      await waitFor(() => {
        expect(screen.queryByTestId('video-transcribing-modal')).not.toBeInTheDocument();
      });
      expect(screen.getByTestId('btn-view-video-transcript')).toBeInTheDocument();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('deve exigir confirmação em popup quando o vídeo já possuir transcrição salva', async () => {
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        segments: [{ start: 0, end: 4, text: 'Nova transcrição' }],
      }),
    });

    try {
      render(
        <ToastProvider>
          <WebinarModal
            isOpen={true}
            initialData={{
              ...mockWebinar,
              videoTranscript: [{ start: 0, end: 5, text: 'Transcrição antiga' }],
            }}
            onClose={vi.fn()}
            onSave={vi.fn()}
          />
        </ToastProvider>
      );

      fireEvent.click(screen.getByTestId('btn-transcribe-video-ai'));

      // Abre popup de confirmação sem disparar requisição ainda
      expect(screen.getByTestId('transcribe-confirm-modal')).toBeInTheDocument();
      expect(screen.getByText(/Transcrever vídeo novamente\?/i)).toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();

      // Clicar fora (no backdrop) não fecha
      fireEvent.click(screen.getByTestId('transcribe-confirm-backdrop'));
      expect(screen.getByTestId('transcribe-confirm-modal')).toBeInTheDocument();

      // Cancelar fecha sem chamar fetch
      fireEvent.click(screen.getByTestId('btn-cancel-retranscribe'));
      expect(screen.queryByTestId('transcribe-confirm-modal')).not.toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();

      // Reabrir e confirmar dispara a transcrição
      fireEvent.click(screen.getByTestId('btn-transcribe-video-ai'));
      fireEvent.click(screen.getByTestId('btn-confirm-retranscribe'));

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledTimes(1);
      });
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('exibe a duração em minutos e segundos do vídeo no bloco de hospedagem', () => {
    render(
      <ToastProvider>
        <WebinarModal
          isOpen={true}
          initialData={{
            ...mockWebinar,
            videoTranscript: [{ start: 0, end: 125, text: 'Trecho final' }],
          }}
          onClose={vi.fn()}
          onSave={vi.fn()}
        />
      </ToastProvider>
    );

    expect(screen.getByTestId('video-duration-badge')).toHaveTextContent('Duração: 2 min 05 s (02:05)');
    expect(screen.getByTestId('input-webinar-duration')).toHaveValue(3);
    expect(screen.getByTestId('auto-duration-hint')).toHaveTextContent('(auto: 2 min 05 s (02:05))');
  });

  it('preenche Duração Total automaticamente ao carregar metadados do vídeo e respeita edição manual', async () => {
    const { container } = render(
      <ToastProvider>
        <WebinarModal isOpen={true} initialData={mockWebinar} onClose={vi.fn()} onSave={vi.fn()} />
      </ToastProvider>
    );

    const durationInput = screen.getByTestId('input-webinar-duration');
    expect(durationInput).toHaveValue(45);

    const videoEl = container.querySelector('video');
    Object.defineProperty(videoEl, 'duration', { value: 875, configurable: true });
    fireEvent.loadedMetadata(videoEl);

    await waitFor(() => {
      expect(durationInput).toHaveValue(15);
    });

    // Edição manual deve ser preservada
    fireEvent.change(durationInput, { target: { value: '20' } });
    expect(durationInput).toHaveValue(20);
  });

  it('permite escolher entre Sempre do Início (instant) e Just-In-Time no modal', () => {
    render(
      <ToastProvider>
        <WebinarModal isOpen={true} initialData={mockWebinar} onClose={vi.fn()} onSave={vi.fn()} />
      </ToastProvider>
    );

    const scheduleSelect = screen.getByTestId('select-schedule-type');
    expect(scheduleSelect).toHaveValue('just_in_time');
    fireEvent.change(scheduleSelect, { target: { value: 'instant' } });
    expect(scheduleSelect).toHaveValue('instant');
  });

  it('não dispara fetch 404 de histórico do chat ou inscritos no modo Criar Novo Webinar', () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy;

    render(
      <ToastProvider>
        <WebinarModal isOpen={true} initialData={null} onClose={vi.fn()} onSave={vi.fn()} />
      </ToastProvider>
    );

    fireEvent.change(screen.getByTestId('input-webinar-title'), { target: { value: 'Call Teste' } });
    fireEvent.click(screen.getByTestId('btn-more-tabs'));
    fireEvent.click(screen.getByTestId('tab-attendees-settings'));

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
