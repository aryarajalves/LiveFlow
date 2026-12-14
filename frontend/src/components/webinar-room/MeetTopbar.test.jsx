import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetTopbar from './MeetTopbar';

describe('MeetTopbar - Barra Superior do LiveFlow Meet', () => {
  it('deve exibir título, badge de gravação, participantes e acionar ações de chat, convite e tela cheia', () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const onOpenParticipants = vi.fn();
    const onToggleChat = vi.fn();
    const onToggleFullscreen = vi.fn();

    render(
      <MeetTopbar
        slug="sala-topbar"
        title="Reunião Estratégica"
        roomStartedAt={Date.now()}
        isModerator={true}
        totalParticipants={3}
        hasRaisedHandsAnywhere={true}
        isRecording={true}
        formattedRecTime="01:05"
        isChatOpen={true}
        isFullscreen={false}
        onOpenParticipants={onOpenParticipants}
        onToggleChat={onToggleChat}
        onToggleFullscreen={onToggleFullscreen}
      />
    );

    expect(screen.getByText('Reunião Estratégica')).toBeInTheDocument();
    expect(screen.getByTestId('recording-status-badge')).toHaveTextContent('GRAVANDO 01:05');
    expect(screen.getByTestId('badge-multi-participants')).toHaveTextContent('3 participantes');

    fireEvent.click(screen.getByTestId('badge-multi-participants'));
    expect(onOpenParticipants).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('btn-topbar-toggle-chat'));
    expect(onToggleChat).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('btn-copy-meet-link'));
    expect(writeTextMock).toHaveBeenCalledWith(`${window.location.origin}/live?slug=sala-topbar`);
    expect(screen.getByTestId('btn-copy-meet-link')).toHaveTextContent('Link Copiado!');

    fireEvent.click(screen.getByTestId('btn-external-meet-tab'));
    expect(onToggleFullscreen).toHaveBeenCalledTimes(1);
  });

  it('deve exibir badge Reconectando... quando isReconnecting for true', () => {
    render(
      <MeetTopbar
        slug="sala-topbar"
        title="Reunião"
        roomStartedAt={Date.now()}
        isModerator={false}
        isReconnecting={true}
        totalParticipants={1}
        hasRaisedHandsAnywhere={false}
        isRecording={false}
        formattedRecTime="00:00"
      />
    );

    expect(screen.getByTestId('meeting-reconnecting-badge')).toHaveTextContent('Reconectando...');
  });
});
