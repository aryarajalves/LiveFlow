import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarRoom from './WebinarRoom';
import WebinarPlayer from './WebinarPlayer';
import WebinarChat from './WebinarChat';
import WebinarOfferCard from './WebinarOfferCard';
import WebinarViewersCounter from './WebinarViewersCounter';
import { ToastProvider } from '../../context/ToastContext';

describe('Webinar Room Components (Sala de Live Simulada)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('WebinarViewersCounter', () => {
    it('deve renderizar o badge de "AO VIVO" e a contagem de espectadores', () => {
      render(<WebinarViewersCounter baseCount={500} isActive={true} />);

      expect(screen.getByText('AO VIVO')).toBeInTheDocument();
      expect(screen.getByText(/500 assistindo/i)).toBeInTheDocument();
    });
  });

  describe('WebinarPlayer (Blindado & Autoplay)', () => {
    it('deve renderizar o elemento de vídeo sem controles nativos e com overlay de ativação de som', () => {
      // Mock de HTMLMediaElement play/pause no jsdom
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(
        <WebinarPlayer
          videoUrl="https://example.com/live.mp4"
          title="Minha Transmissão"
          initialTime={0}
        />
      );

      const video = screen.getByTestId('webinar-video');
      expect(video).toBeInTheDocument();
      expect(video).not.toHaveAttribute('controls');

      // Overlay chamativo para contornar o bloqueio de som dos navegadores
      const unlockOverlay = screen.getByTestId('audio-unlock-overlay');
      expect(unlockOverlay).toBeInTheDocument();
      expect(screen.getByText(/Sua transmissão já começou!/i)).toBeInTheDocument();

      // Ao clicar para ativar o som, o overlay deve sumir
      fireEvent.click(screen.getByTestId('unlock-audio-button'));
      expect(screen.queryByTestId('audio-unlock-overlay')).not.toBeInTheDocument();
    });

    it('deve alternar o mudo através da barra de controles segura', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(<WebinarPlayer videoUrl="https://example.com/live.mp4" />);

      const toggleMuteBtn = screen.getByTestId('toggle-mute-button');
      expect(toggleMuteBtn).toBeInTheDocument();

      // Clica para desmutar
      fireEvent.click(toggleMuteBtn);
      const video = screen.getByTestId('webinar-video');
      expect(video.muted).toBe(false);
    });

    it('deve exibir overlay de erro explicativo amigável quando o vídeo falhar no carregamento (onError)', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(<WebinarPlayer videoUrl="https://example.com/broken-link.mp4" />);

      const video = screen.getByTestId('webinar-video');
      // Dispara erro de carregamento na mídia
      fireEvent.error(video);

      const errorOverlay = screen.getByTestId('video-error-overlay');
      expect(errorOverlay).toBeInTheDocument();
      expect(screen.getByText('Transmissão Indisponível')).toBeInTheDocument();
      expect(screen.getByText(/Não foi possível reproduzir este vídeo/i)).toBeInTheDocument();
      expect(screen.getByTestId('btn-retry-video')).toBeInTheDocument();
    });

    it('deve sincronizar o tempo com segurança ao disparar loadedmetadata', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(<WebinarPlayer videoUrl="https://example.com/live.mp4" initialTime={150} />);

      const video = screen.getByTestId('webinar-video');
      Object.defineProperty(video, 'duration', { value: 300, writable: true });
      fireEvent.loadedMetadata(video);

      expect(video.currentTime).toBe(150);
    });
  });

  describe('WebinarChat (Roteirizado & Interativo)', () => {
    const mockScripted = [
      { id: 'm1', offset: 5, author: 'Carlos Silva', text: 'Boa noite pessoal!' },
      { id: 'm2', offset: 15, author: 'Suporte', text: 'Dúvidas podem mandar aqui.', isModerator: true },
      { id: 'm3', offset: 40, author: 'Ana Souza', text: 'Aula excelente!' },
    ];

    it('deve exibir apenas as mensagens do roteiro cujo offset foi alcançado pelo vídeo', () => {
      const { rerender } = render(
        <WebinarChat currentTime={0} scriptedMessages={mockScripted} userName="Testador" />
      );

      // No segundo 0, nenhuma mensagem de offset >= 5 deve aparecer
      expect(screen.queryByText('Boa noite pessoal!')).not.toBeInTheDocument();

      // Avança o vídeo para 10 segundos -> m1 deve aparecer
      rerender(<WebinarChat currentTime={10} scriptedMessages={mockScripted} userName="Testador" />);
      expect(screen.getByText('Boa noite pessoal!')).toBeInTheDocument();
      expect(screen.queryByText('Dúvidas podem mandar aqui.')).not.toBeInTheDocument();

      // Avança o vídeo para 20 segundos -> m1 e m2 aparecem, mas m3 ainda não
      rerender(<WebinarChat currentTime={20} scriptedMessages={mockScripted} userName="Testador" />);
      expect(screen.getByText('Boa noite pessoal!')).toBeInTheDocument();
      expect(screen.getByText('Dúvidas podem mandar aqui.')).toBeInTheDocument();
      expect(screen.getByText('Moderador')).toBeInTheDocument();
      expect(screen.queryByText('Aula excelente!')).not.toBeInTheDocument();
    });

    it('deve permitir que o participante real envie mensagens e marque com o badge "Você"', () => {
      render(<WebinarChat currentTime={10} scriptedMessages={mockScripted} userName="João Silva" />);

      const input = screen.getByTestId('chat-input-field');
      const sendBtn = screen.getByTestId('chat-send-button');

      fireEvent.change(input, { target: { value: 'Minha dúvida ao vivo' } });
      fireEvent.click(sendBtn);

      expect(screen.getByText('Minha dúvida ao vivo')).toBeInTheDocument();
      expect(screen.getByText('Você')).toBeInTheDocument();
      expect(input.value).toBe('');
    });
  });

  describe('WebinarOfferCard (Gatilho de Vendas Temporizado)', () => {
    const mockOffer = {
      triggerTime: 30,
      title: 'Método LiveFlow Pro',
      description: 'Oferta especial liberada durante a aula.',
      originalPrice: 'R$ 997,00',
      promoPrice: 'R$ 497,00',
      buttonText: 'COMPRAR AGORA',
      checkoutUrl: 'https://pay.hotmart.com/exemplo',
      durationSeconds: 300,
      initialSpots: 10,
    };

    it('não deve renderizar a oferta antes do triggerTime', () => {
      render(<WebinarOfferCard offer={mockOffer} currentTime={20} />);
      expect(screen.queryByTestId('webinar-offer-card')).not.toBeInTheDocument();
    });

    it('deve exibir o card de oferta no momento exato do pitch com urgência e link de checkout', () => {
      render(<WebinarOfferCard offer={mockOffer} currentTime={35} />);

      const card = screen.getByTestId('webinar-offer-card');
      expect(card).toBeInTheDocument();
      expect(screen.getByText('Método LiveFlow Pro')).toBeInTheDocument();
      expect(screen.getByText('R$ 497,00')).toBeInTheDocument();
      expect(screen.getByText(/Restam apenas/i)).toBeInTheDocument();

      const ctaBtn = screen.getByTestId('offer-cta-button');
      expect(ctaBtn).toHaveAttribute('href', 'https://pay.hotmart.com/exemplo');
      expect(screen.getByText('COMPRAR AGORA')).toBeInTheDocument();
    });
  });

  describe('WebinarRoom (Integração Completa)', () => {
    it('deve renderizar a sala completa com título, player e chat limpos sem botão de voltar ao painel', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(
        <WebinarRoom
          title="Webinar Demonstrativo"
        />
      );

      expect(screen.getByText('Webinar Demonstrativo')).toBeInTheDocument();
      expect(screen.queryByTestId('room-back-button')).not.toBeInTheDocument();
      expect(screen.getByTestId('webinar-player-container')).toBeInTheDocument();
      expect(screen.getByTestId('webinar-chat')).toBeInTheDocument();
    });

    it('deve renderizar a logo da live quando logoUrl for fornecido', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(
        <WebinarRoom
          title="Live com Logo"
          logoUrl="https://exemplo.com/logo-minha-empresa.png"
        />
      );

      const logo = screen.getByTestId('room-brand-logo');
      expect(logo).toBeInTheDocument();
      expect(logo).toHaveAttribute('src', 'https://exemplo.com/logo-minha-empresa.png');
    });

    it('deve renderizar a sala de reunião ao vivo (LiveMeetingRoom) sem contador fake, sem oferta, com compartilhamento de tela e gravação', () => {
      render(
        <ToastProvider>
          <WebinarRoom
            slug="mentoria-exclusiva"
            title="Mentoria Fechada Ao Vivo"
            transmissionType="live_meeting"
            userName="Aryaraj Fernandes"
          />
        </ToastProvider>
      );

      expect(screen.getByTestId('live-meeting-room')).toBeInTheDocument();
      expect(screen.getByTestId('meet-grid-stage')).toBeInTheDocument();
      expect(screen.getByTestId('meet-local-participant-tile')).toBeInTheDocument();
      expect(screen.getByTestId('meet-bottom-dock')).toBeInTheDocument();
      expect(screen.getByTestId('btn-copy-meet-link')).toBeInTheDocument();
      expect(screen.getByTestId('badge-multi-participants')).toHaveTextContent(/1 participante/i);
      expect(screen.queryByTestId('webinar-video')).not.toBeInTheDocument();

      // Em reunião ao vivo, a barra superior externa do webinar NÃO é renderizada (usa barra limpa interna)
      expect(screen.queryByTestId('webinar-room-header')).not.toBeInTheDocument();

      // Em reunião ao vivo, NÃO exibe o contador fake de "assistindo"
      expect(screen.queryByText(/assistindo/i)).not.toBeInTheDocument();

      // Em reunião, NÃO tem oferta na parte de baixo
      expect(screen.queryByTestId('offer-banner-card')).not.toBeInTheDocument();

      // Chat da Reunião limpo (sem comentários roteirizados fakes)
      expect(screen.getByText('Chat da Reunião')).toBeInTheDocument();
      expect(screen.queryByText('Rodrigo Alves')).not.toBeInTheDocument();

      // Controles de Microfone e Câmera na barra estilo Google Meet
      const camBtn = screen.getByTestId('btn-meet-camera');
      fireEvent.click(camBtn);
      expect(screen.getByTestId('meet-local-avatar')).toHaveTextContent('AF');

      // Compartilhamento de tela
      const screenBtn = screen.getByTestId('btn-meet-screenshare');
      fireEvent.click(screenBtn);
      expect(screen.getByTestId('screenshare-active-banner')).toBeInTheDocument();
      expect(screen.getByTestId('meet-screenshare-tile')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('btn-stop-screenshare'));
      expect(screen.queryByTestId('screenshare-active-banner')).not.toBeInTheDocument();

      // Gravação da reunião
      const recBtn = screen.getByTestId('btn-meet-record');
      fireEvent.click(recBtn);
      expect(screen.getByTestId('recording-status-badge')).toHaveTextContent(/GRAVANDO/i);
      fireEvent.click(recBtn);
      expect(screen.queryByTestId('recording-status-badge')).not.toBeInTheDocument();
      expect(screen.getByTestId('recording-saved-banner')).toBeInTheDocument();
      expect(screen.getByTestId('download-recording-link')).toBeInTheDocument();

      // Clicar para copiar link de convite para outras pessoas entrarem
      fireEvent.click(screen.getByTestId('btn-copy-meet-link'));
      expect(screen.getByText(/Link Copiado!/i)).toBeInTheDocument();
    });

    it('deve permitir recolher a aba de chat e reabri-la pelo dock inferior ou barra superior', () => {
      render(
        <ToastProvider>
          <WebinarRoom
            slug="mentoria-exclusiva"
            title="Mentoria Fechada Ao Vivo"
            transmissionType="live_meeting"
            userName="Aryaraj Fernandes"
          />
        </ToastProvider>
      );

      // Chat está visível inicialmente
      expect(screen.getByTestId('webinar-chat')).toBeInTheDocument();
      const collapseBtn = screen.getByTestId('btn-collapse-chat');
      expect(collapseBtn).toBeInTheDocument();

      // Clica no botão de recolher da aba do chat
      fireEvent.click(collapseBtn);
      expect(screen.queryByTestId('webinar-chat')).not.toBeInTheDocument();

      // Grid expande ocupando toda a tela com classe is-chat-collapsed
      const roomGrid = screen.getByTestId('webinar-room-grid');
      expect(roomGrid).toHaveClass('is-chat-collapsed');

      // Botão no dock inferior agora permite reabrir o chat
      const dockChatBtn = screen.getByTestId('btn-dock-chat');
      expect(dockChatBtn).toBeInTheDocument();
      fireEvent.click(dockChatBtn);

      // Chat é reaberto com sucesso
      expect(screen.getByTestId('webinar-chat')).toBeInTheDocument();
      expect(roomGrid).not.toHaveClass('is-chat-collapsed');
    });

    it('deve permitir levantar e abaixar a mão via dock com indicador visual', async () => {
      render(
        <ToastProvider>
          <WebinarRoom
            slug="mentoria-exclusiva"
            title="Mentoria Fechada Ao Vivo"
            transmissionType="live_meeting"
            userName="Aryaraj Fernandes"
          />
        </ToastProvider>
      );

      const raiseHandBtn = screen.getByTestId('btn-meet-raise-hand');
      expect(raiseHandBtn).toBeInTheDocument();
      expect(screen.queryByTestId('hand-badge-local')).not.toBeInTheDocument();

      // Clica para levantar a mão
      fireEvent.click(raiseHandBtn);
      await waitFor(() => {
        expect(screen.getByTestId('hand-badge-local')).toBeInTheDocument();
      });
      expect(raiseHandBtn).toHaveClass('is-hand-active');

      // Clica novamente para abaixar
      fireEvent.click(raiseHandBtn);
      await waitFor(() => {
        expect(screen.queryByTestId('hand-badge-local')).not.toBeInTheDocument();
      });
      expect(raiseHandBtn).not.toHaveClass('is-hand-active');
    });

    it('deve permitir alternar o supressor de ruído no dock inferior', () => {
      render(
        <ToastProvider>
          <WebinarRoom
            slug="mentoria-exclusiva"
            title="Mentoria Fechada Ao Vivo"
            transmissionType="live_meeting"
            userName="Aryaraj Fernandes"
          />
        </ToastProvider>
      );

      const noiseBtn = screen.getByTestId('btn-meet-noise-suppression');
      expect(noiseBtn).toBeInTheDocument();
      expect(noiseBtn).toHaveClass('is-noise-on'); // Ativo por padrão
      expect(screen.getByText('Supressor Ativo')).toBeInTheDocument();

      // Desativa
      fireEvent.click(noiseBtn);
      expect(noiseBtn).not.toHaveClass('is-noise-on');
      expect(screen.getByText('Supressor')).toBeInTheDocument();

      // Reativa
      fireEvent.click(noiseBtn);
      expect(noiseBtn).toHaveClass('is-noise-on');
      expect(screen.getByText('Supressor Ativo')).toBeInTheDocument();
    });

    it('deve abrir o modal de participantes com contagem, lista e painel de moderação para administradores', () => {
      render(
        <ToastProvider>
          <WebinarRoom
            slug="mentoria-exclusiva"
            title="Mentoria Fechada Ao Vivo"
            transmissionType="live_meeting"
            userName="Aryaraj Fernandes"
            isSuperAdmin={true}
          />
        </ToastProvider>
      );

      // Abre o modal de participantes pelo dock
      const openModalBtn = screen.getByTestId('btn-dock-participants');
      fireEvent.click(openModalBtn);

      expect(screen.getByTestId('meet-participants-modal')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Participantes/i })).toBeInTheDocument();
      expect(screen.getByTestId('participant-row-local')).toBeInTheDocument();
      expect(screen.getByTestId('tag-admin-local')).toHaveTextContent(/Admin/i);

      // Fecha o modal pelo botão único de fechar
      fireEvent.click(screen.getByTestId('btn-close-participants-modal'));
      expect(screen.queryByTestId('meet-participants-modal')).not.toBeInTheDocument();
    });

    it('deve renderizar botão "Voltar ao Painel" quando onBack for fornecido e acioná-lo ao clicar', () => {
      const handleBackMock = vi.fn();
      render(
        <WebinarRoom
          slug="aula-gravada"
          title="Como Escalar Vendas com Lives Gravadas"
          transmissionType="recorded"
          onBack={handleBackMock}
        />
      );

      const backBtn = screen.getByTestId('room-back-btn');
      expect(backBtn).toBeInTheDocument();
      expect(backBtn).toHaveTextContent(/Voltar ao Painel/i);

      fireEvent.click(backBtn);
      expect(handleBackMock).toHaveBeenCalledTimes(1);
    });

    it('ao sair da chamada ao vivo deve tentar fechar a aba e exibir tela amigável de encerramento', () => {
      const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => {});
      const handleBackMock = vi.fn();

      render(
        <ToastProvider>
          <WebinarRoom
            slug="reuniao-teste"
            title="Reunião ao Vivo Teste"
            transmissionType="live_meeting"
            onBack={handleBackMock}
          />
        </ToastProvider>
      );

      // Clica no botão Sair da barra de controles do Meet
      const hangupBtn = screen.getByTestId('btn-meet-hangup');
      expect(hangupBtn).toBeInTheDocument();
      fireEvent.click(hangupBtn);

      // window.close() deve ser chamado
      expect(closeSpy).toHaveBeenCalled();

      // Tela amigável de encerramento da chamada deve ser exibida
      expect(screen.getByTestId('meet-left-screen')).toBeInTheDocument();
      expect(screen.getByText(/Você saiu da chamada/i)).toBeInTheDocument();
      expect(screen.getByText(/Esta aba pode ser fechada com segurança/i)).toBeInTheDocument();

      // Botão explícito para fechar a aba
      const closeTabBtn = screen.getByTestId('btn-close-left-tab');
      fireEvent.click(closeTabBtn);
      expect(closeSpy).toHaveBeenCalledTimes(2);

      // Botão para voltar ao painel
      const backLeftBtn = screen.getByTestId('btn-back-left-screen');
      fireEvent.click(backLeftBtn);
      expect(handleBackMock).toHaveBeenCalledTimes(1);

      closeSpy.mockRestore();
    });
  });

  describe('Modularização CSS da Sala (Clean Code)', () => {
    it('deve possuir todos os arquivos de estilo modularizados com menos de 500 linhas cada', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const roomCssFiles = [
        'webinar-room.css',
        'webinar-player.css',
        'webinar-chat.css',
        'webinar-offer.css',
        'live-meeting-room.css',
        'meet-participants-modal.css',
      ];

      roomCssFiles.forEach((file) => {
        const filePath = path.resolve(__dirname, file);
        expect(fs.existsSync(filePath)).toBe(true);
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');
        expect(lines.length).toBeLessThan(500);
      });
    });
  });
});
