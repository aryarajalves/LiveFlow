import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetReactionsPicker, { MEET_REACTION_EMOJIS } from './MeetReactionsPicker';

describe('MeetReactionsPicker - Barra de Reações no Vídeo', () => {
  it('deve abrir a barra com os 9 emojis ao clicar no botão e disparar onSendReaction ao escolher um emoji', () => {
    const onSendReaction = vi.fn();
    render(<MeetReactionsPicker onSendReaction={onSendReaction} />);

    expect(screen.queryByTestId('meet-reactions-bar')).toBeNull();

    fireEvent.click(screen.getByTestId('btn-meet-reactions'));
    expect(screen.getByTestId('meet-reactions-bar')).toBeInTheDocument();

    MEET_REACTION_EMOJIS.forEach((emoji, idx) => {
      expect(screen.getByTestId(`btn-reaction-${idx}`)).toHaveTextContent(emoji);
    });

    fireEvent.click(screen.getByTestId('btn-reaction-1'));
    expect(onSendReaction).toHaveBeenCalledWith('👍');

    // Fecha ao clicar fora
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('meet-reactions-bar')).toBeNull();
  });
});
