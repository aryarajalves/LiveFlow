import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import WebinarChatHistoryTab from './WebinarChatHistoryTab';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarChatHistoryTab - Histórico do Chat do Meet', () => {
  const sampleData = {
    general: [
      {
        id: 'msg-1',
        authorName: 'Aryaraj',
        authorPhone: '+558599999999',
        text: 'Bom dia equipe!',
        parentId: null,
        reactions: { '👍': ['peer-1'] },
        timestamp: 1732450000000,
      },
      {
        id: 'msg-2',
        authorName: 'Naruto',
        authorPhone: '',
        text: 'Bom dia!',
        parentId: 'msg-1',
        reactions: {},
        timestamp: 1732450060000,
      },
    ],
    admin: [
      {
        id: 'adm-1',
        authorName: 'Aryaraj',
        authorPhone: '+558599999999',
        text: 'Mensagem secreta dos admins',
        parentId: null,
        reactions: {},
        timestamp: 1732450120000,
      },
    ],
  };

  let fetchSpy;

  beforeEach(() => {
    localStorage.setItem('auth_token', 'jwt-teste-123');
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
      if (opts?.method === 'DELETE') {
        return { ok: true, json: async () => ({ status: 'ok', deleted: 3 }) };
      }
      return { ok: true, json: async () => sampleData };
    });
  });

  afterEach(() => {
    localStorage.removeItem('auth_token');
    fetchSpy.mockRestore();
  });

  it('deve carregar Chat Geral e Chat Admins com threads, reações e telefone, e permitir limpar via confirmação', async () => {
    render(
      <ToastProvider>
        <WebinarChatHistoryTab webinarId={10} webinarSlug="sala-teste" />
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('history-msg-msg-1')).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/webinars/10/meet-chat?channel=general&page=1&limit=15',
      expect.objectContaining({ headers: { Authorization: 'Bearer jwt-teste-123' } })
    );

    expect(screen.getByText('Bom dia equipe!')).toBeInTheDocument();
    expect(screen.getByText(/Bom dia!/i)).toBeInTheDocument();
    expect(screen.getByText(/👍 1/)).toBeInTheDocument();
    expect(screen.getByText(/8599999999/)).toBeInTheDocument();
    expect(screen.getByTestId('chat-history-bar')).toBeInTheDocument();

    // Alterna para Chat Admins
    fireEvent.click(screen.getByTestId('btn-history-tab-admin'));
    await waitFor(() => {
      expect(screen.getByTestId('history-msg-adm-1')).toBeInTheDocument();
    });
    expect(screen.getByText('Mensagem secreta dos admins')).toBeInTheDocument();

    // Abre popup de confirmação para limpar histórico
    fireEvent.click(screen.getByTestId('btn-open-clear-chat-history'));
    expect(screen.getByTestId('confirm-clear-chat-modal')).toBeInTheDocument();

    // Clicar no backdrop NÃO fecha o popup
    fireEvent.click(screen.getByTestId('confirm-clear-chat-backdrop'));
    expect(screen.getByTestId('confirm-clear-chat-modal')).toBeInTheDocument();

    // Confirma limpeza
    fireEvent.click(screen.getByTestId('btn-confirm-clear-chat'));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/webinars/10/meet-chat',
        expect.objectContaining({ method: 'DELETE' })
      );
    });
    expect(screen.getByTestId('chat-history-empty')).toBeInTheDocument();
  });

  it('em modo gravado oculta Chat Admins e permite promover mensagem real ao Roteiro do Chat', async () => {
    const promoteSpy = vi.fn();
    render(
      <ToastProvider>
        <WebinarChatHistoryTab webinarId={10} webinarSlug="sala-teste" isRecordedMode={true} onPromoteToScript={promoteSpy} />
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('history-msg-msg-1')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('btn-history-tab-admin')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('btn-promote-msg-msg-1'));
    expect(promoteSpy).toHaveBeenCalledTimes(1);
  });
});
