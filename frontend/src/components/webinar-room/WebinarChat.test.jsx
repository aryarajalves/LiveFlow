import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WebinarChat from './WebinarChat';

describe('WebinarChat (Separadores de Data, Edição e Exclusão com Confirmação)', () => {
  it('exibe separadores por dia e data+horário nas mensagens do Chat da Reunião', () => {
    const now = Date.now();
    const yesterday = now - 86400000;
    const messages = [
      { id: 'm1', authorName: 'Participante 1', text: 'Msg de ontem', timestamp: yesterday },
      { id: 'm2', authorName: 'Participante 2', text: 'Msg de hoje 1', timestamp: now - 60000 },
      { id: 'm3', authorName: 'Participante 3', text: 'Msg de hoje 2', timestamp: now },
    ];

    render(
      <WebinarChat
        isLiveMeeting={true}
        chatTitle="Chat da Reunião"
        externalMessages={messages}
      />
    );

    expect(screen.getByText(/Ontem ·/i)).toBeInTheDocument();
    expect(screen.getByText(/Hoje ·/i)).toBeInTheDocument();
    expect(screen.getByTestId('chat-time-m1').textContent).toMatch(/\d{2}\/\d{2} · \d{2}:\d{2}/);
    expect(screen.getByTestId('chat-time-m2').textContent).toMatch(/\d{2}\/\d{2} · \d{2}:\d{2}/);
  });

  it('permite editar a própria mensagem inline e excluir via popup de confirmação que não fecha ao clicar fora', () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const now = Date.now();
    const messages = [
      { id: 'm-me', authorName: 'Aryaraj', text: 'Texto errado', isMe: true, timestamp: now },
      { id: 'm-other', authorName: 'Hok', text: 'Comentário de outro', isMe: false, timestamp: now },
    ];

    render(
      <WebinarChat
        isLiveMeeting={true}
        canAccessAdminChat={true}
        chatTitle="Chat da Reunião"
        externalMessages={messages}
        onEditMessage={onEdit}
        onDeleteMessage={onDelete}
      />
    );

    // Editar só aparece na própria mensagem
    expect(screen.getByTestId('btn-edit-chat-m-me')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-edit-chat-m-other')).not.toBeInTheDocument();

    // Edita a própria mensagem
    fireEvent.click(screen.getByTestId('btn-edit-chat-m-me'));
    const input = screen.getByTestId('input-edit-chat-message');
    fireEvent.change(input, { target: { value: 'Texto corrigido' } });
    fireEvent.click(screen.getByTestId('btn-save-edit-chat-msg'));
    expect(onEdit).toHaveBeenCalledWith('m-me', 'Texto corrigido', false);

    // Excluir abre popup de confirmação (admin pode excluir de outros também)
    fireEvent.click(screen.getByTestId('btn-delete-chat-m-other'));
    expect(screen.getByTestId('chat-delete-confirm-modal')).toBeInTheDocument();

    // Clicar no backdrop NÃO fecha o popup
    fireEvent.click(screen.getByTestId('chat-delete-confirm-backdrop'));
    expect(screen.getByTestId('chat-delete-confirm-modal')).toBeInTheDocument();

    // Confirmar chama onDelete e fecha popup
    fireEvent.click(screen.getByTestId('btn-confirm-delete-chat-msg'));
    expect(onDelete).toHaveBeenCalledWith('m-other', false);
    expect(screen.queryByTestId('chat-delete-confirm-modal')).not.toBeInTheDocument();
  });
});
