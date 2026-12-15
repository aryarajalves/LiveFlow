import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarManagement from './WebinarManagement';
import WebinarList from './WebinarList';
import WebinarModal from './WebinarModal';
import WebinarChatTimelineEditor from './WebinarChatTimelineEditor';
import WebinarOfferEditor from './WebinarOfferEditor';
import DeleteWebinarModal from './DeleteWebinarModal';
import { ToastProvider } from '../../context/ToastContext';

describe('Webinar Management Module (Painel do Produtor)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const mockWebinars = [
    {
      id: 'web-1',
      title: 'Live de Vendas Automáticas',
      slug: 'live-vendas',
      scheduleType: 'just_in_time',
      videoUrl: 'https://example.com/video.mp4',
      durationMinutes: 45,
      baseViewers: 300,
      status: 'active',
      scriptedMessages: [{ id: 'm1', offset: 10, author: 'Carlos', text: 'Top!' }],
      offer: { triggerTime: 120, title: 'Oferta Pro', promoPrice: 'R$ 497' },
    },
    {
      id: 'web-2',
      title: 'Funil Perpétuo 100k',
      slug: 'funil-100k',
      transmissionType: 'google_meet',
      meetUrl: 'https://meet.google.com/abc-defg-hij',
      scheduleType: 'instant',
      videoUrl: 'https://example.com/video2.mp4',
      durationMinutes: 60,
      baseViewers: 150,
      status: 'draft',
      scriptedMessages: [],
      offer: { triggerTime: 300, title: 'Mentoria VIP', promoPrice: 'R$ 997' },
    },
  ];

  describe('WebinarList Component', () => {
    it('deve listar os webinars cadastrados e permitir filtragem por busca', () => {
      const handleOpenLive = vi.fn();
      const handleEdit = vi.fn();
      const handleDeletePrompt = vi.fn();
      const handleCreateNew = vi.fn();

      render(
        <WebinarList
          webinars={mockWebinars}
          onOpenLive={handleOpenLive}
          onEdit={handleEdit}
          onDeletePrompt={handleDeletePrompt}
          onCreateNew={handleCreateNew}
        />
      );

      expect(screen.getByText('Live de Vendas Automáticas')).toBeInTheDocument();
      expect(screen.getByText('Funil Perpétuo 100k')).toBeInTheDocument();
      expect(screen.getByTestId('transmission-pill-web-2')).toHaveTextContent(/LiveFlow Meet/i);

      // Live gravada exibe duração e audiência inicial; Reunião ao Vivo não exibe
      expect(screen.getByTestId('card-meta-web-1')).toBeInTheDocument();
      expect(screen.getByText('45 min de live')).toBeInTheDocument();
      expect(screen.getByText('~300 espectadores')).toBeInTheDocument();
      expect(screen.queryByTestId('card-meta-web-2')).not.toBeInTheDocument();
      expect(screen.queryByText('60 min de live')).not.toBeInTheDocument();
      expect(screen.queryByText('~150 espectadores')).not.toBeInTheDocument();

      // Filtragem por busca
      const searchInput = screen.getByTestId('search-webinar-input');
      fireEvent.change(searchInput, { target: { value: 'Perpétuo' } });

      expect(screen.queryByText('Live de Vendas Automáticas')).not.toBeInTheDocument();
      expect(screen.getByText('Funil Perpétuo 100k')).toBeInTheDocument();
    });

    it('deve filtrar webinars por status (Todos, Ativos, Rascunhos)', () => {
      render(<WebinarList webinars={mockWebinars} />);

      // Clica no filtro "Ativos"
      fireEvent.click(screen.getByTestId('filter-active-btn'));
      expect(screen.getByText('Live de Vendas Automáticas')).toBeInTheDocument();
      expect(screen.queryByText('Funil Perpétuo 100k')).not.toBeInTheDocument();

      // Clica no filtro "Rascunhos"
      fireEvent.click(screen.getByTestId('filter-draft-btn'));
      expect(screen.queryByText('Live de Vendas Automáticas')).not.toBeInTheDocument();
      expect(screen.getByText('Funil Perpétuo 100k')).toBeInTheDocument();
    });

    it('deve chamar os callbacks de ação ao clicar nos botões do card e não exibir botão de inscrição', () => {
      const handleOpenLive = vi.fn();
      const handleEdit = vi.fn();
      const handleDeletePrompt = vi.fn();

      render(
        <WebinarList
          webinars={mockWebinars}
          onOpenLive={handleOpenLive}
          onEdit={handleEdit}
          onDeletePrompt={handleDeletePrompt}
        />
      );

      // Não deve ter mais o botão de Inscrição
      expect(screen.queryByText('Inscrição')).not.toBeInTheDocument();

      const watchLiveBtn = screen.getByTestId('watch-live-btn-web-1');
      expect(watchLiveBtn).toHaveAttribute('href', '/live?slug=live-vendas');
      expect(watchLiveBtn).toHaveAttribute('target', '_blank');

      fireEvent.click(watchLiveBtn);
      expect(handleOpenLive).toHaveBeenCalledWith(mockWebinars[0]);

      fireEvent.click(screen.getByTestId('edit-webinar-btn-web-1'));
      expect(handleEdit).toHaveBeenCalledWith(mockWebinars[0]);

      fireEvent.click(screen.getByTestId('delete-webinar-btn-web-1'));
      expect(handleDeletePrompt).toHaveBeenCalledWith(mockWebinars[0]);
    });

    it('deve copiar o link completo de acesso ao clicar no botão de copiar', async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      });
      const handleCopyLink = vi.fn();

      render(<WebinarList webinars={mockWebinars} onCopyLink={handleCopyLink} />);

      const copyBtn = screen.getByTestId('copy-link-btn-web-2');
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith(`${window.location.origin}/live?slug=funil-100k`);
        expect(handleCopyLink).toHaveBeenCalled();
        expect(copyBtn).toHaveTextContent('Copiado!');
      });
    });

    it('deve exibir a barra de paginação mesmo com apenas 2 webinars', () => {
      render(<WebinarList webinars={mockWebinars} />);

      expect(screen.getByTestId('webinars-pagination')).toBeInTheDocument();
      expect(screen.getByTestId('webinars-pagination-summary')).toHaveTextContent(
        'Mostrando 1–2 de 2 webinars'
      );
      expect(screen.getByTestId('webinars-page-indicator')).toHaveTextContent('Página 1 de 1');
      expect(screen.getByTestId('btn-webinars-prev-page')).toBeDisabled();
      expect(screen.getByTestId('btn-webinars-next-page')).toBeDisabled();
    });

    it('deve paginar os cards de webinars quando ultrapassar pageSize e permitir alterar itens por página', () => {
      const manyWebinars = Array.from({ length: 8 }, (_, i) => ({
        id: `w-${i + 1}`,
        title: `Webinar ${i + 1}`,
        slug: `webinar-${i + 1}`,
        status: 'active',
        transmissionType: 'live_meeting',
        scheduleType: 'instant',
        durationMinutes: 60,
        baseViewers: 100,
      }));

      render(<WebinarList webinars={manyWebinars} pageSize={6} />);

      expect(screen.getByText('Webinar 1')).toBeInTheDocument();
      expect(screen.getByText('Webinar 6')).toBeInTheDocument();
      expect(screen.queryByText('Webinar 7')).not.toBeInTheDocument();
      expect(screen.getByTestId('webinars-pagination-summary')).toHaveTextContent(
        'Mostrando 1–6 de 8 webinars'
      );

      expect(screen.getByTestId('webinars-page-indicator')).toHaveTextContent('Página 1 de 2');
      fireEvent.click(screen.getByTestId('btn-webinars-next-page'));
      expect(screen.getByTestId('webinars-page-indicator')).toHaveTextContent('Página 2 de 2');
      expect(screen.getByTestId('webinars-pagination-summary')).toHaveTextContent(
        'Mostrando 7–8 de 8 webinars'
      );
      expect(screen.getByText('Webinar 7')).toBeInTheDocument();
      expect(screen.queryByText('Webinar 1')).not.toBeInTheDocument();

      // Altera quantidade de itens por página para 9
      fireEvent.change(screen.getByTestId('webinars-page-size-select'), {
        target: { value: '9' },
      });

      expect(screen.getByTestId('webinars-page-indicator')).toHaveTextContent('Página 1 de 1');
      expect(screen.getByTestId('webinars-pagination-summary')).toHaveTextContent(
        'Mostrando 1–8 de 8 webinars'
      );
      expect(screen.getByText('Webinar 1')).toBeInTheDocument();
      expect(screen.getByText('Webinar 8')).toBeInTheDocument();
    });
  });

  describe('WebinarChatTimelineEditor Component', () => {
    it('deve adicionar um novo comentário programado na linha do tempo', () => {
      const handleChange = vi.fn();
      const initialMessages = [{ id: '1', offset: 30, author: 'Ana', text: 'Boa noite!' }];

      render(<WebinarChatTimelineEditor messages={initialMessages} onChange={handleChange} />);

      expect(screen.getByText('Ana')).toBeInTheDocument();
      expect(screen.getByText('00:30')).toBeInTheDocument();

      // Preenche os campos de minuto/segundo, autor e texto
      fireEvent.change(screen.getByTestId('chat-min-input'), { target: { value: '2' } });
      fireEvent.change(screen.getByTestId('chat-sec-input'), { target: { value: '15' } });
      fireEvent.change(screen.getByTestId('chat-author-input'), { target: { value: 'Roberto' } });
      fireEvent.change(screen.getByTestId('chat-text-input'), { target: { value: '111 ouvindo bem!' } });
      fireEvent.click(screen.getByTestId('chat-moderator-checkbox'));

      fireEvent.click(screen.getByTestId('btn-add-script-message'));

      expect(handleChange).toHaveBeenCalled();
      const updatedList = handleChange.mock.calls[0][0];
      expect(updatedList.length).toBe(2);
      expect(updatedList.some((m) => m.author === 'Roberto' && m.offset === 135)).toBe(true);
    });
  });

  describe('WebinarOfferEditor Component', () => {
    it('deve atualizar os campos da oferta ao digitar', () => {
      const handleChange = vi.fn();
      const mockOffer = {
        triggerTime: 600,
        title: 'Curso Completo',
        promoPrice: 'R$ 497',
        checkoutUrl: 'https://pay.hotmart.com',
        buttonText: 'COMPRAR',
      };

      render(<WebinarOfferEditor offer={mockOffer} onChange={handleChange} />);

      const titleInput = screen.getByTestId('offer-title-input');
      fireEvent.change(titleInput, { target: { value: 'Novo Título Oferta' } });

      expect(handleChange).toHaveBeenCalled();
      expect(handleChange.mock.calls[0][0].title).toBe('Novo Título Oferta');
    });
  });

  describe('DeleteWebinarModal Component', () => {
    it('deve abrir modal de confirmação e acionar o callback com o id', () => {
      const handleConfirm = vi.fn();
      const handleClose = vi.fn();

      render(
        <DeleteWebinarModal
          isOpen={true}
          webinar={mockWebinars[0]}
          onConfirm={handleConfirm}
          onClose={handleClose}
        />
      );

      expect(screen.getByText(/Excluir Webinar/i)).toBeInTheDocument();
      expect(screen.getByText(/"Live de Vendas Automáticas"/i)).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('confirm-delete-webinar-btn'));
      expect(handleConfirm).toHaveBeenCalledWith('web-1');

      fireEvent.click(screen.getByTestId('cancel-delete-webinar-btn'));
      expect(handleClose).toHaveBeenCalled();
    });
  });

  describe('WebinarManagement Integration', () => {
    it('deve renderizar o módulo completo e permitir fluxo de criação e exclusão', async () => {
      render(
        <ToastProvider>
          <WebinarManagement onOpenLiveWebinar={vi.fn()} />
        </ToastProvider>
      );

      expect(screen.getByText('Gerenciamento de Webinars')).toBeInTheDocument();

      // Abrir modal de criação
      fireEvent.click(screen.getByTestId('create-webinar-btn'));
      expect(screen.getByTestId('webinar-editor-modal')).toBeInTheDocument();

      // Preencher título e salvar
      const titleInput = screen.getByTestId('input-webinar-title');
      fireEvent.change(titleInput, { target: { value: 'Webinar de Teste Unitário' } });

      const logoInput = screen.getByTestId('input-webinar-logourl');
      fireEvent.change(logoInput, { target: { value: 'https://exemplo.com/minha-logo.png' } });

      fireEvent.click(screen.getByTestId('submit-webinar-btn'));

      // Verifica se o novo webinar foi adicionado na lista
      await waitFor(() => {
        expect(screen.getByText('Webinar de Teste Unitário')).toBeInTheDocument();
      });
    });

    it('deve iniciar vazio sem exibir webinars de demonstração quando o banco está limpo', async () => {
      localStorage.setItem('auth_token', 'fake-token');
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      });

      render(
        <ToastProvider>
          <WebinarManagement onOpenLiveWebinar={vi.fn()} />
        </ToastProvider>
      );

      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledWith('/api/v1/webinars', expect.any(Object));
      });
      expect(screen.queryByText(/Como Multiplicar Suas Vendas/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Funil Perpétuo de Alta Conversão/i)).not.toBeInTheDocument();
    });
  });
});
