import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ToastProvider } from '../../context/ToastContext';
import WebinarChatHistoryTab from './WebinarChatHistoryTab';

describe('WebinarChatHistoryTab (Mensagens Reais, Minutagem e Moderador)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('auth_token', 'tok-hist');
  });

  it('exibe minutagem do vídeo, abre popup de confirmação ao usar no roteiro e envia resposta como moderador', async () => {
    const fetchMock = vi.fn().mockImplementation((url) => {
      if (String(url).includes('/moderator-reply')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'ok', saved_to_script: true }),
        });
      }
      if (String(url).includes('/meet-chat/msg-1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'ok', deleted: 2 }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          items: [
            {
              id: 'msg-1',
              authorName: 'Aryaraj',
              authorPhone: '85988141614',
              text: 'Qual o link da garantia?',
              videoOffsetSeconds: 272,
              isModerator: false,
              timestamp: 1765710000000,
              reactions: {},
            },
          ],
          replies: [
            {
              id: 'rep-1',
              parentId: 'msg-1',
              authorName: 'Equipe de Suporte',
              text: 'Garantia incondicional de 7 dias!',
              isModerator: true,
              timestamp: 1765710010000,
              reactions: {},
            },
          ],
          total: 1,
          page: 1,
          total_pages: 1,
        }),
      });
    });
    global.fetch = fetchMock;
    const onPromoteToScript = vi.fn();
    const parentSubmit = vi.fn((e) => e.preventDefault());

    render(
      <ToastProvider>
        <form onSubmit={parentSubmit}>
          <WebinarChatHistoryTab
            webinarId={10}
            webinarSlug="live-teste"
            isRecordedMode={true}
            onPromoteToScript={onPromoteToScript}
          />
        </form>
      </ToastProvider>
    );

    expect(await screen.findByTestId('history-video-offset-msg-1')).toHaveTextContent('04:32 (272s) do vídeo');
    expect(screen.getByTestId('btn-history-tab-general')).toHaveTextContent('Chat Geral (1)');
    expect(screen.getByTestId('chat-history-page-indicator')).toHaveTextContent('Página 1 de 1 · 1 registro(s)');
    expect(screen.getByTestId('chat-history-scroll-list')).not.toContainElement(screen.getByTestId('chat-history-page-indicator'));

    // Respostas não devem aparecer inline de primeira; aparecem no popup ao clicar em Ver resposta
    expect(screen.queryByTestId('history-reply-moderator-rep-1')).not.toBeInTheDocument();
    const viewRepliesBtn = screen.getByTestId('btn-view-replies-msg-1');
    expect(viewRepliesBtn).toHaveTextContent('Ver resposta (1)');
    fireEvent.click(viewRepliesBtn);

    expect(screen.getByTestId('history-replies-modal')).toBeInTheDocument();
    expect(screen.getByTestId('history-reply-moderator-rep-1')).toHaveStyle({ background: 'rgb(239, 246, 255)' });

    // Clicar no backdrop não fecha o popup
    fireEvent.click(screen.getByTestId('history-replies-modal-backdrop'));
    expect(screen.getByTestId('history-replies-modal')).toBeInTheDocument();

    // Fecha pelo botão explícito
    fireEvent.click(screen.getByTestId('btn-close-history-replies'));
    expect(screen.queryByTestId('history-replies-modal')).not.toBeInTheDocument();

    // Testar popup de confirmação no + Usar no Roteiro
    fireEvent.click(screen.getByTestId('btn-promote-msg-msg-1'));
    expect(screen.getByTestId('promote-script-confirm-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('promote-script-confirm-backdrop'));
    expect(screen.getByTestId('promote-script-confirm-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-confirm-promote-script'));
    expect(onPromoteToScript).toHaveBeenCalledWith(expect.objectContaining({ id: 'msg-1', videoOffsetSeconds: 272 }));

    // Testar popup Responder como Moderador com checkbox de salvar no roteiro
    fireEvent.click(screen.getByTestId('btn-reply-moderator-msg-1'));
    expect(screen.getByTestId('moderator-reply-modal')).toBeInTheDocument();
    expect(screen.getByTestId('moderator-reply-video-offset')).toHaveTextContent('04:32 (272s) do vídeo');
    expect(screen.getByTestId('input-moderator-reply-author')).toHaveStyle({ width: '100%' });
    expect(screen.getByTestId('input-moderator-reply-text')).toHaveStyle({ width: '100%' });
    fireEvent.change(screen.getByTestId('input-moderator-reply-text'), {
      target: { value: '@Aryaraj Garantia de 7 dias!' },
    });
    fireEvent.click(screen.getByTestId('checkbox-save-reply-to-script'));
    fireEvent.click(screen.getByTestId('btn-send-moderator-reply'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/webinars/10/moderator-reply',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(onPromoteToScript).toHaveBeenCalledTimes(2);
    expect(parentSubmit).not.toHaveBeenCalled();

    // Testar exclusão de mensagem completa com popup de confirmação
    fireEvent.click(screen.getByTestId('btn-delete-history-msg-msg-1'));
    expect(screen.getByTestId('delete-history-msg-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('delete-history-msg-backdrop'));
    expect(screen.getByTestId('delete-history-msg-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-confirm-delete-history-msg'));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/webinars/10/meet-chat/msg-1',
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });
});
