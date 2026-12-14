import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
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

    it('deve exibir mensagem enviada na live gravada com o mesmo visual dos demais comentários (sem badge Você ou divisor de data)', () => {
      render(<WebinarChat currentTime={10} scriptedMessages={mockScripted} userName="João Silva" />);

      const input = screen.getByTestId('chat-input-field');
      const sendBtn = screen.getByTestId('chat-send-button');

      fireEvent.change(input, { target: { value: 'Minha dúvida ao vivo' } });
      fireEvent.click(sendBtn);

      expect(screen.getByText('Minha dúvida ao vivo')).toBeInTheDocument();
      expect(screen.queryByText('Você')).not.toBeInTheDocument();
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

    it('deve renderizar a sala de reunião ao vivo (LiveMeetingRoom) sem contador fake, sem oferta, com compartilhamento de tela e gravação', async () => {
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
      // Convidado comum (sem isSuperAdmin/Admin) não vê o botão de participantes
      expect(screen.queryByTestId('badge-multi-participants')).not.toBeInTheDocument();
      expect(screen.queryByTestId('btn-dock-participants')).not.toBeInTheDocument();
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

      // Compartilhamento de tela bloqueado por padrão para convidado comum (não-admin)
      const screenBtn = screen.getByTestId('btn-meet-screenshare');
      expect(screenBtn).toBeDisabled();
      expect(screenBtn).toHaveTextContent('Tela Bloqueada');

      // Gravação da reunião (acessível pelo menu "Mais opções") com cronômetro avançando
      vi.useFakeTimers();
      fireEvent.click(screen.getByTestId('btn-meet-more-options'));
      const recBtn = screen.getByTestId('btn-meet-record');
      fireEvent.click(recBtn);
      expect(screen.getByTestId('recording-status-badge')).toHaveTextContent('GRAVANDO 00:00');
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByTestId('recording-status-badge')).toHaveTextContent('GRAVANDO 00:03');
      vi.useRealTimers();
      fireEvent.click(screen.getByTestId('btn-meet-more-options'));
      fireEvent.click(screen.getByTestId('btn-meet-record'));
      expect(screen.queryByTestId('recording-status-badge')).not.toBeInTheDocument();
      // Modal para renomear antes de enviar ao Backblaze B2
      const recNameInput = screen.getByTestId('input-recording-name');
      fireEvent.change(recNameInput, { target: { value: 'Mentoria Ao Vivo - Parte 1' } });
      fireEvent.click(screen.getByTestId('btn-confirm-save-recording'));
      await waitFor(() => {
        expect(screen.getByTestId('recording-saved-banner')).toBeInTheDocument();
      });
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

      fireEvent.click(screen.getByTestId('btn-meet-more-options'));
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

      // Abre o modal de participantes pelo menu "Mais opções" do dock
      fireEvent.click(screen.getByTestId('btn-meet-more-options'));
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

    it('deve respeitar as preferências de microfone mutado e câmera aberta salvas na pré-entrada', () => {
      sessionStorage.setItem(
        'liveflow_media_prefs_sala-prefs',
        JSON.stringify({ micActive: false, cameraActive: true, noiseSuppressionOn: true, backgroundBlurOn: false })
      );

      render(
        <ToastProvider>
          <WebinarRoom
            slug="sala-prefs"
            title="Sala com Preferências"
            transmissionType="live_meeting"
            userName="Natsu"
          />
        </ToastProvider>
      );

      expect(screen.getByTestId('btn-meet-mic').className).toContain('is-off');
      expect(screen.getByTestId('btn-meet-camera').className).not.toContain('is-off');
      expect(screen.getByTestId('mic-off-icon-local')).toBeInTheDocument();
      sessionStorage.removeItem('liveflow_media_prefs_sala-prefs');
    });

    it('deve permitir abrir Minhas Informações pelo menu Mais opções e atualizar o nome na chamada', () => {
      render(
        <ToastProvider>
          <WebinarRoom
            slug="sala-perfil"
            title="Sala Perfil"
            transmissionType="live_meeting"
            userName="Natsu"
          />
        </ToastProvider>
      );

      fireEvent.click(screen.getByTestId('btn-meet-more-options'));
      fireEvent.click(screen.getByTestId('btn-meet-edit-profile'));
      expect(screen.getByTestId('meet-profile-modal')).toBeInTheDocument();

      fireEvent.change(screen.getByTestId('input-profile-name'), { target: { value: 'Natsu Dragneel' } });
      fireEvent.click(screen.getByTestId('btn-save-profile-modal'));

      expect(screen.queryByTestId('meet-profile-modal')).toBeNull();
      expect(screen.getByTestId('meet-local-participant-tile')).toHaveTextContent('Natsu Dragneel (Você)');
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

      // Tela amigável de encerramento da chamada deve ser exibida sem botão de fechar aba
      expect(screen.getByTestId('meet-left-screen')).toBeInTheDocument();
      expect(screen.getByText(/Você saiu da chamada/i)).toBeInTheDocument();
      expect(screen.getByText(/Esta aba pode ser fechada com segurança/i)).toBeInTheDocument();
      expect(screen.queryByTestId('btn-close-left-tab')).toBeNull();

      // Botão "Voltar para a reunião" reconecta o participante na sala ao vivo
      const rejoinBtn = screen.getByTestId('btn-rejoin-meeting');
      fireEvent.click(rejoinBtn);
      expect(screen.queryByTestId('meet-left-screen')).not.toBeInTheDocument();
      expect(screen.getByTestId('live-meeting-room')).toBeInTheDocument();

      closeSpy.mockRestore();
    });

    it('deve exibir a aba Chat Admins apenas quando canAccessAdminChat for true e alternar entre chats', () => {
      const onSendExternal = vi.fn();
      const onSendAdmin = vi.fn();

      const { rerender } = render(
        <WebinarChat
          isLiveMeeting={true}
          canAccessAdminChat={false}
          externalMessages={[]}
          adminMessages={[]}
          onSendExternalMessage={onSendExternal}
          onSendAdminMessage={onSendAdmin}
        />
      );

      // Convidado comum não vê abas de canal nem o número de WhatsApp no chat
      expect(screen.queryByTestId('chat-channel-tabs')).not.toBeInTheDocument();

      // Dono / Admin vê aba Chat Geral, Chat Admins, número de WhatsApp, horário de Brasília, reações e threads
      const fixedTs = Date.UTC(2026, 10, 23, 17, 40, 0); // 23/11/2026 14:40 em Brasília (UTC-3)
      const onReact = vi.fn();
      rerender(
        <WebinarChat
          isLiveMeeting={true}
          canAccessAdminChat={true}
          externalMessages={[
            { id: 'm1', authorName: 'Naruto', authorPhone: '(11) 98888-7777', text: 'Olá!', isMe: false, timestamp: fixedTs },
            { id: 'm2', parentId: 'm1', authorName: 'Host', authorPhone: '(11) 91111-2222', text: 'Bem-vindo!', isMe: true, timestamp: fixedTs },
          ]}
          adminMessages={[{ id: 'a1', authorName: 'Host', authorPhone: '(11) 91111-2222', text: 'Oi equipe', isMe: false, timestamp: fixedTs }]}
          onSendExternalMessage={onSendExternal}
          onSendAdminMessage={onSendAdmin}
          onReactMessage={onReact}
        />
      );

      expect(screen.getByTestId('chat-channel-tabs')).toBeInTheDocument();
      // O WhatsApp aparece em linha própria para mensagens de outros participantes, e fica oculto nas próprias mensagens ("Você")
      expect(screen.getByTestId('chat-author-phone-m1')).toHaveTextContent('(11) 98888-7777');
      expect(screen.getByTestId('chat-time-m1')).toHaveTextContent('14:40');
      expect(screen.getByTestId('chat-time-m1')).toHaveAttribute('title', '23/11/2026 às 14:40');

      // Resposta não aparece inline abaixo da mensagem, mas sim o texto "1 resposta" que abre o Popup da Thread
      expect(screen.queryByText('Bem-vindo!')).not.toBeInTheDocument();
      expect(screen.getByTestId('btn-open-thread-m1')).toHaveTextContent('1 resposta');

      // Reagir à mensagem m1 abrindo o seletor discreto 😊+
      fireEvent.click(screen.getByTestId('btn-open-reaction-picker-m1'));
      fireEvent.click(screen.getByTestId('btn-react-m1-👍'));
      expect(onReact).toHaveBeenCalledWith('m1', '👍', false);
      expect(screen.getByTestId('reaction-count-m1-👍')).toHaveTextContent('1');

      // Ao clicar em "1 resposta" (ou "Responder"), abre o Popup centralizado da Thread
      fireEvent.click(screen.getByTestId('btn-open-thread-m1'));
      expect(screen.getByTestId('chat-thread-modal')).toBeInTheDocument();
      expect(screen.getByText('Bem-vindo!')).toBeInTheDocument();
      // Na resposta m2 enviada por "Você" (isMe: true), seu próprio WhatsApp não é exibido para não poluir
      expect(screen.queryByTestId('chat-author-phone-m2')).not.toBeInTheDocument();

      // Enviar nova resposta dentro do Popup da Thread
      fireEvent.change(screen.getByTestId('thread-reply-input'), { target: { value: 'Nova resposta na thread' } });
      fireEvent.submit(screen.getByTestId('thread-reply-form'));
      expect(onSendExternal).toHaveBeenCalledWith('Nova resposta na thread', 'm1');

      // Fecha o popup da thread pelo botão único X
      fireEvent.click(screen.getByTestId('btn-close-thread-modal'));
      expect(screen.queryByTestId('chat-thread-modal')).not.toBeInTheDocument();

      // Alternar para Chat Admins
      fireEvent.click(screen.getByTestId('tab-chat-admin'));
      expect(screen.getByText('Oi equipe')).toBeInTheDocument();
      expect(screen.getByTestId('chat-author-phone-a1')).toHaveTextContent('(11) 91111-2222');

      fireEvent.change(screen.getByTestId('chat-input-field'), { target: { value: 'Mensagem interna' } });
      fireEvent.submit(screen.getByTestId('chat-input-form'));
      expect(onSendAdmin).toHaveBeenCalledWith('Mensagem interna', null);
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

  describe('Slider de Volume e Oferta Opcional', () => {
    it('deve ajustar o volume do vídeo pelo slider da barra de controles', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(<WebinarPlayer />);
      const video = screen.getByTestId('webinar-video');
      const slider = screen.getByTestId('volume-slider');

      expect(slider).toBeInTheDocument();
      fireEvent.change(slider, { target: { value: '0.45' } });
      expect(video.volume).toBeCloseTo(0.45, 2);
      expect(video.muted).toBe(false);

      fireEvent.change(slider, { target: { value: '0' } });
      expect(video.volume).toBe(0);
      expect(video.muted).toBe(true);
    });

    it('não deve exibir oferta demo quando slug for informado sem oferta configurada', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(
        <WebinarRoom
          slug="live-sem-oferta"
          title="Live Sem Oferta"
          initialTime={30}
        />
      );

      expect(screen.queryByTestId('webinar-offer-card')).not.toBeInTheDocument();
    });

    it('deve permitir recolher e reabrir a aba de comentários na live gravada', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();

      render(<WebinarRoom title="Live com Chat Recolhível" />);

      expect(screen.getByTestId('webinar-chat')).toBeInTheDocument();
      expect(screen.queryByTestId('btn-reopen-chat')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('btn-collapse-chat'));
      expect(screen.queryByTestId('webinar-chat')).not.toBeInTheDocument();
      expect(screen.getByTestId('btn-reopen-chat')).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('btn-reopen-chat'));
      expect(screen.getByTestId('webinar-chat')).toBeInTheDocument();
      expect(screen.queryByTestId('btn-reopen-chat')).not.toBeInTheDocument();
    });

    it('deve exibir imediatamente e persistir mensagem enviada no chat de live gravada dentro do WebinarRoom', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();
      const originalFetch = global.fetch;
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
      global.fetch = fetchMock;

      try {
        render(<WebinarRoom slug="live-teste" title="Live Gravada" userName="Aryaraj" />);

        fireEvent.change(screen.getByTestId('chat-input-field'), {
          target: { value: 'Minha mensagem na live gravada!' },
        });
        fireEvent.click(screen.getByTestId('chat-send-button'));

        expect(screen.getByText('Minha mensagem na live gravada!')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/v1/webinars/public/live-teste/chat-messages',
          expect.objectContaining({ method: 'POST' })
        );
      } finally {
        global.fetch = originalFetch;
      }
    });

    it('deve carregar e exibir os comentários cadastrados do webinar via sync sem usar mensagens demo', async () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();
      const originalFetch = global.fetch;
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          slug: 'teta-de-vaca',
          title: 'teta de vaca',
          current_time: 20,
          current_viewers: 380,
          scripted_messages: [
            { id: 101, offset_seconds: 10, author_name: 'Juliana Santos', message_text: 'Comentário real cadastrado!', is_moderator: false },
          ],
          active_offer: null,
        }),
      });

      try {
        render(<WebinarRoom slug="teta-de-vaca" title="teta de vaca" />);
        expect(await screen.findByText('Comentário real cadastrado!')).toBeInTheDocument();
        expect(screen.queryByText(/Peguei papel e caneta para anotar tudo!/i)).not.toBeInTheDocument();
      } finally {
        global.fetch = originalFetch;
      }
    });

    it('deve enviar video_offset_seconds ao comentar e exibir respostas ao vivo de moderador', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();
      const onRecordedUserMessage = vi.fn();

      render(
        <WebinarChat
          currentTime={135}
          scriptedMessages={[]}
          liveModeratorMessages={[{ id: 'mod-1', authorName: 'Equipe de Suporte', text: '@Maria O link está abaixo!' }]}
          userName="Maria"
          onRecordedUserMessage={onRecordedUserMessage}
        />
      );

      expect(screen.getByText('@Maria O link está abaixo!')).toBeInTheDocument();
      expect(screen.getByText('Moderador')).toBeInTheDocument();

      fireEvent.change(screen.getByTestId('chat-input-field'), { target: { value: 'Dúvida no minuto 2!' } });
      fireEvent.click(screen.getByTestId('chat-send-button'));
      expect(onRecordedUserMessage).toHaveBeenCalledWith('Dúvida no minuto 2!', 135);
    });

    it('exibe botão discreto separado de WhatsApp na hora da oferta e registra clique de progresso', () => {
      window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();
      window.HTMLMediaElement.prototype.pause = vi.fn();
      const originalFetch = global.fetch;
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
      global.fetch = fetchMock;

      try {
        render(
          <WebinarRoom
            slug="live-com-suporte"
            title="Live com Suporte"
            leadId={77}
            initialTime={60}
            offer={{
              triggerTime: 30,
              title: 'Produto VIP',
              description: 'Desc',
              originalPrice: 'R$ 997',
              promoPrice: 'R$ 497',
              buttonText: 'COMPRAR',
              checkoutUrl: 'https://pay.hotmart.com/vip',
              durationSeconds: 300,
              initialSpots: 10,
              supportWhatsappNumber: '5511999998888',
              supportWhatsappMessage: 'Olá, dúvida sobre o VIP',
            }}
          />
        );

        const waBtn = screen.getByTestId('btn-discrete-whatsapp-support');
        expect(waBtn).toBeInTheDocument();
        expect(waBtn.getAttribute('href')).toContain('https://wa.me/5511999998888');

        fireEvent.click(waBtn);
        expect(fetchMock).toHaveBeenCalledWith(
          '/api/v1/webinars/public/live-com-suporte/attendee-progress',
          expect.objectContaining({ method: 'POST' })
        );
      } finally {
        global.fetch = originalFetch;
      }
    });
  });
});
