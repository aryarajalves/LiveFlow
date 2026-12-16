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

  it('exibe aviso quando não há transcrição e libera o botão Gerar Roteiro com IA quando houver transcrição', () => {
    const { rerender } = render(
      <WebinarChatTimelineEditor
        messages={[]}
        onChange={vi.fn()}
        videoTranscript={[]}
      />
    );

    expect(screen.queryByTestId('btn-open-ai-chat-script')).not.toBeInTheDocument();
    expect(screen.getByTestId('ai-script-requires-transcript-hint')).toBeInTheDocument();

    rerender(
      <WebinarChatTimelineEditor
        messages={[]}
        onChange={vi.fn()}
        videoTranscript={[{ start: 0, end: 5, text: 'Olá pessoal!' }]}
      />
    );

    expect(screen.getByTestId('btn-open-ai-chat-script')).toBeInTheDocument();
    expect(screen.queryByTestId('ai-script-requires-transcript-hint')).not.toBeInTheDocument();
  });

  it('permite editar minuto, segundo, autor e texto de um comentário existente', () => {
    const onChange = vi.fn();
    render(
      <WebinarChatTimelineEditor
        messages={[{ id: 'm-1', offset: 15, author: 'Juliana', text: 'Oi, Arie!', isModerator: false }]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByTestId('edit-script-message-m-1'));
    fireEvent.change(screen.getByTestId('edit-msg-min'), { target: { value: '1' } });
    fireEvent.change(screen.getByTestId('edit-msg-sec'), { target: { value: '20' } });
    fireEvent.change(screen.getByTestId('edit-msg-author'), { target: { value: 'Juliana Santos' } });
    fireEvent.change(screen.getByTestId('edit-msg-text'), { target: { value: 'Oi, Aryaraj!' } });
    fireEvent.click(screen.getByTestId('btn-save-edit-msg'));

    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'm-1',
        offset: 80,
        author: 'Juliana Santos',
        text: 'Oi, Aryaraj!',
      }),
    ]);
  });

  it('permite selecionar comentários individuais ou todos e excluir em massa com confirmação', () => {
    const onChange = vi.fn();
    const list = [
      { id: 'c-1', offset: 10, author: 'Ana', text: 'Msg 1', isModerator: false },
      { id: 'c-2', offset: 20, author: 'Bia', text: 'Msg 2', isModerator: false },
      { id: 'c-3', offset: 30, author: 'Caio', text: 'Msg 3', isModerator: false },
    ];

    render(<WebinarChatTimelineEditor messages={list} onChange={onChange} pageSize={2} />);

    // Seleciona apenas c-1 e abre confirmação
    fireEvent.click(screen.getByTestId('select-comment-checkbox-c-1'));
    expect(screen.getByTestId('btn-bulk-delete-comments')).toHaveTextContent('Excluir Selecionados (1)');
    fireEvent.click(screen.getByTestId('btn-bulk-delete-comments'));

    // Clicar no backdrop não fecha o modal de confirmação
    expect(screen.getByTestId('bulk-delete-comments-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('bulk-delete-comments-backdrop'));
    expect(screen.getByTestId('bulk-delete-comments-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-confirm-bulk-delete-comments'));
    expect(onChange).toHaveBeenLastCalledWith([list[1], list[2]]);

    // Selecionar todos (inclusive c-3 da página 2) e excluir em massa
    fireEvent.click(screen.getByTestId('checkbox-select-all-comments'));
    expect(screen.getByTestId('btn-bulk-delete-comments')).toHaveTextContent('Excluir Selecionados (3)');
    fireEvent.click(screen.getByTestId('btn-bulk-delete-comments'));
    fireEvent.click(screen.getByTestId('btn-confirm-bulk-delete-comments'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('exibe offsets em segundos corretamente como MM:SS (180s -> 03:00, 182s -> 03:02, 203s -> 03:23) e atualiza offsetSeconds ao editar', () => {
    const onChange = vi.fn();
    const list = [
      { id: 's-1', offset: 180, offsetSeconds: 180, author: 'Priscila', text: 'Hospedagem?', isModerator: false },
      { id: 's-2', offset: 182, offsetSeconds: 182, author: 'Mariana', text: 'Página lenta!', isModerator: false },
      { id: 's-3', offset: 203, offsetSeconds: 203, author: 'Renata', text: 'VPS!', isModerator: false },
    ];

    render(<WebinarChatTimelineEditor messages={list} onChange={onChange} pageSize={10} />);

    expect(screen.getByText('03:00')).toBeInTheDocument();
    expect(screen.getByText('03:02')).toBeInTheDocument();
    expect(screen.getByText('03:23')).toBeInTheDocument();
    expect(screen.queryByText('00:03')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('edit-script-message-s-1'));
    fireEvent.change(screen.getByTestId('edit-msg-min'), { target: { value: '4' } });
    fireEvent.change(screen.getByTestId('edit-msg-sec'), { target: { value: '15' } });
    fireEvent.click(screen.getByTestId('btn-save-edit-msg'));

    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: 's-1', offset: 255, offsetSeconds: 255 }),
      ])
    );
  });

  it('filtra comentários do roteiro por país e exibe a bandeira/tag do país em cada mensagem', () => {
    const list = [
      { id: 'p-1', offset: 10, author: 'Ana Silva', text: 'Oi de SP!', country: 'Brasil', isModerator: false },
      { id: 'p-2', offset: 20, author: 'Tiago Costa', text: 'Olá de Lisboa!', country: 'Portugal', isModerator: false },
      { id: 'p-3', offset: 30, author: 'John Smith', text: 'Hello from Miami!', country: 'Estados Unidos', isModerator: false },
    ];

    render(<WebinarChatTimelineEditor messages={list} onChange={vi.fn()} pageSize={10} />);

    expect(screen.getByTestId('comment-country-badge-p-1')).toHaveTextContent('Brasil');
    expect(screen.getByTestId('comment-country-badge-p-2')).toHaveTextContent('Portugal');
    expect(screen.getByTestId('comment-country-badge-p-3')).toHaveTextContent('Estados Unidos');

    const filterSelect = screen.getByTestId('select-chat-script-country-filter');
    fireEvent.change(filterSelect, { target: { value: 'Portugal' } });

    expect(screen.getByText('Tiago Costa')).toBeInTheDocument();
    expect(screen.queryByText('Ana Silva')).not.toBeInTheDocument();
    expect(screen.queryByText('John Smith')).not.toBeInTheDocument();

    fireEvent.change(filterSelect, { target: { value: 'all' } });
    expect(screen.getByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getByText('John Smith')).toBeInTheDocument();
  });
});
