import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WebinarChatTimelineEditor from './WebinarChatTimelineEditor';

describe('WebinarChatTimelineEditor (Roteiro do Chat Simulado com Paginação)', () => {
  it('pagina os comentários programados e permite navegar entre páginas', () => {
    const messages = Array.from({ length: 7 }, (_, i) => ({
      id: `sc-${i + 1}`,
      offset: (i + 1) * 10,
      author: `Autor ${i + 1}`,
      text: `Comentário ${i + 1}`,
      isModerator: false,
    }));

    render(
      <WebinarChatTimelineEditor
        messages={messages}
        onChange={vi.fn()}
        pageSize={5}
      />
    );

    expect(screen.getByText('Comentário 1')).toBeInTheDocument();
    expect(screen.getByText('Comentário 5')).toBeInTheDocument();
    expect(screen.queryByText('Comentário 6')).not.toBeInTheDocument();
    expect(screen.getByTestId('timeline-chat-page-indicator')).toHaveTextContent('Página 1 de 2 · 7 registro(s)');

    fireEvent.click(screen.getByTestId('btn-timeline-chat-next-page'));
    expect(screen.getByText('Comentário 6')).toBeInTheDocument();
    expect(screen.getByText('Comentário 7')).toBeInTheDocument();
    expect(screen.queryByText('Comentário 1')).not.toBeInTheDocument();
    expect(screen.getByTestId('timeline-chat-page-indicator')).toHaveTextContent('Página 2 de 2 · 7 registro(s)');
  });
});
