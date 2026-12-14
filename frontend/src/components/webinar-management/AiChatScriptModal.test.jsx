import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ToastProvider } from '../../context/ToastContext';
import VideoTranscriptModal from './VideoTranscriptModal';
import AiChatScriptModal from './AiChatScriptModal';

describe('VideoTranscriptModal e AiChatScriptModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('auth_token', 'tok-ai');
  });

  it('exibe transcrição com timestamps e fecha apenas pelo botão', () => {
    const onClose = vi.fn();
    render(
      <ToastProvider>
        <VideoTranscriptModal
          isOpen={true}
          segments={[{ start: 65, end: 72, text: 'Sejam todos bem-vindos!' }]}
          onClose={onClose}
        />
      </ToastProvider>
    );

    expect(screen.getByText('[01:05]')).toBeInTheDocument();
    expect(screen.getByText('Sejam todos bem-vindos!')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('video-transcript-backdrop'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('btn-close-transcript'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gera roteiro com IA usando a transcrição salva e aplica na lista', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'ok',
        messages: [{ id: 'ai-1', offset: 12, author: 'Camila', text: '111!', isModerator: false }],
      }),
    });
    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <ToastProvider>
        <AiChatScriptModal
          isOpen={true}
          webinarId={1}
          videoTranscript={[{ start: 5, end: 10, text: 'Digitem 111' }]}
          onApplyMessages={onApply}
          onClose={onClose}
        />
      </ToastProvider>
    );

    fireEvent.change(screen.getByTestId('ai-script-names-input'), { target: { value: 'Camila, Lucas' } });
    fireEvent.click(screen.getByTestId('btn-confirm-generate-ai-script'));

    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('exibe popup centralizado durante a geração de comentários e fecha ao concluir', async () => {
    let resolveFetch;
    global.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <ToastProvider>
        <AiChatScriptModal
          isOpen={true}
          webinarId={1}
          videoTranscript={[{ start: 5, end: 10, text: 'Digitem 111' }]}
          onApplyMessages={onApply}
          onClose={onClose}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('btn-confirm-generate-ai-script'));

    expect(await screen.findByTestId('ai-generating-comments-modal')).toBeInTheDocument();
    expect(screen.getByText(/Gerando Comentários com IA/i)).toBeInTheDocument();

    // Clicar fora não fecha o popup
    fireEvent.click(screen.getByTestId('ai-generating-comments-backdrop'));
    expect(screen.getByTestId('ai-generating-comments-modal')).toBeInTheDocument();

    resolveFetch({
      ok: true,
      json: async () => ({
        status: 'ok',
        messages: [{ id: 'ai-1', offset: 12, author: 'Camila', text: '111!', isModerator: false }],
      }),
    });

    await waitFor(() => {
      expect(screen.queryByTestId('ai-generating-comments-modal')).not.toBeInTheDocument();
    });
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('permite selecionar proporção de gênero (só mulheres, só homens ou porcentagem) e envia female_percentage', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'ok',
        messages: [{ id: 'ai-1', offset: 12, author: 'Camila', text: 'Adorei!', isModerator: false }],
      }),
    });
    global.fetch = fetchMock;

    render(
      <ToastProvider>
        <AiChatScriptModal
          isOpen={true}
          webinarId={1}
          videoTranscript={[{ start: 5, end: 10, text: 'Olá!' }]}
          onApplyMessages={vi.fn()}
          onClose={vi.fn()}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('btn-gender-only-female'));
    expect(screen.getByTestId('ai-gender-summary')).toHaveTextContent('Mulheres: 100% · Homens: 0%');

    fireEvent.click(screen.getByTestId('btn-gender-only-male'));
    expect(screen.getByTestId('ai-gender-summary')).toHaveTextContent('Mulheres: 0% · Homens: 100%');

    fireEvent.change(screen.getByTestId('ai-gender-slider'), { target: { value: '80' } });
    expect(screen.getByTestId('ai-gender-summary')).toHaveTextContent('Mulheres: 80% · Homens: 20%');

    fireEvent.change(screen.getByTestId('ai-script-presenter-input'), { target: { value: 'Aryaraj' } });
    fireEvent.change(screen.getByTestId('ai-script-admins-input'), { target: { value: 'Equipe de Suporte, Marcos' } });
    fireEvent.click(screen.getByTestId('btn-confirm-generate-ai-script'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sentBody.female_percentage).toBe(80);
    expect(sentBody.presenter_name).toBe('Aryaraj');
    expect(sentBody.admin_names).toBe('Equipe de Suporte, Marcos');
  });
});
