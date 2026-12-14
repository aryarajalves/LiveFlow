import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import WebinarChat from './WebinarChat';

describe('WebinarChat (Separadores de Data e Horário)', () => {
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
});
