import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetStageGrid from './MeetStageGrid';

describe('MeetStageGrid - Maximizar Tela Compartilhada', () => {
  const baseProps = {
    isSharingScreen: false,
    onToggleScreenShare: vi.fn(),
    screenVideoRef: { current: null },
    screenStream: null,
    attachStream: vi.fn(),
    peerId: 'local-1',
    userName: 'Naruto',
    cameraStream: { id: 'cam-local' },
    cameraOn: true,
    micOn: true,
    isLocalHandRaised: false,
    isLocalAdmin: true,
    backgroundBlurOn: false,
    canModerate: true,
    remotePeers: [],
    onMuteRemotePeer: vi.fn(),
    onLowerHand: vi.fn(),
  };

  it('deve exibir botão Maximizar e selo Apresentando para participante remoto compartilhando tela e permitir maximizar/restaurar', () => {
    const remotePeer = {
      id: 'peer-2',
      name: 'Aryaraj',
      stream: { id: 'stream-peer-2' },
      cameraOn: false,
      micOn: true,
      isSharingScreen: true,
      isAdmin: true,
    };

    const { container } = render(
      <MeetStageGrid {...baseProps} remotePeers={[remotePeer]} />
    );

    expect(screen.getByTestId('presenting-badge-peer-2')).toHaveTextContent('Apresentando');
    const maxBtn = screen.getByTestId('btn-maximize-peer-peer-2');
    expect(maxBtn).toHaveTextContent('Maximizar');

    const peerTile = screen.getByTestId('meet-peer-peer-2');
    expect(peerTile.className).not.toContain('is-maximized');

    // Clica em Maximizar
    fireEvent.click(maxBtn);
    expect(peerTile.className).toContain('is-maximized');
    expect(container.querySelector('.meet-stage-area.has-maximized-tile')).toBeTruthy();
    expect(maxBtn).toHaveTextContent('Restaurar');

    // Restaura via tecla Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(peerTile.className).not.toContain('is-maximized');
    expect(maxBtn).toHaveTextContent('Maximizar');
  });

  it('deve permitir maximizar e restaurar o tile local de compartilhamento de tela', () => {
    const { rerender } = render(
      <MeetStageGrid
        {...baseProps}
        isSharingScreen={true}
        screenStream={{ id: 'screen-local' }}
      />
    );

    const screenTile = screen.getByTestId('meet-screenshare-tile');
    const maxLocalScreenBtn = screen.getByTestId('btn-maximize-local-screenshare');
    expect(maxLocalScreenBtn).toHaveTextContent('Maximizar');

    fireEvent.click(maxLocalScreenBtn);
    expect(screenTile.className).toContain('is-maximized');
    expect(maxLocalScreenBtn).toHaveTextContent('Restaurar');

    // Clica novamente para restaurar
    fireEvent.click(maxLocalScreenBtn);
    expect(screenTile.className).not.toContain('is-maximized');

    // Se maximizar e o compartilhamento parar, limpa o estado sem erro
    fireEvent.click(maxLocalScreenBtn);
    expect(screenTile.className).toContain('is-maximized');
    rerender(<MeetStageGrid {...baseProps} isSharingScreen={false} screenStream={null} />);
    expect(screen.queryByTestId('meet-screenshare-tile')).toBeNull();
  });

  it('deve exibir botão de mutar e desmutar (pedir áudio) diretamente na tela principal para moderadores', () => {
    const onMuteRemotePeer = vi.fn();
    const onRequestUnmutePeer = vi.fn();

    const { rerender } = render(
      <MeetStageGrid
        {...baseProps}
        canModerate={true}
        onMuteRemotePeer={onMuteRemotePeer}
        onRequestUnmutePeer={onRequestUnmutePeer}
        remotePeers={[{ id: 'peer-2', name: 'Aryaraj', cameraOn: false, micOn: true }]}
      />
    );

    const muteBtn = screen.getByTestId('btn-quick-mute-peer-2');
    expect(muteBtn.className).toContain('btn-mod-quick-unmute');
    fireEvent.click(muteBtn);
    expect(onMuteRemotePeer).toHaveBeenCalledWith('peer-2', 'Aryaraj');

    rerender(
      <MeetStageGrid
        {...baseProps}
        canModerate={true}
        onMuteRemotePeer={onMuteRemotePeer}
        onRequestUnmutePeer={onRequestUnmutePeer}
        remotePeers={[{ id: 'peer-2', name: 'Aryaraj', cameraOn: false, micOn: false }]}
      />
    );

    const unmuteBtn = screen.getByTestId('btn-quick-unmute-peer-2');
    expect(unmuteBtn.className).toContain('btn-mod-quick-mute');
    fireEvent.click(unmuteBtn);
    expect(onRequestUnmutePeer).toHaveBeenCalledWith('peer-2', 'Aryaraj');
  });

  it('deve exibir a foto/logo do usuário (local e remoto) quando a câmera estiver desligada', () => {
    render(
      <MeetStageGrid
        {...baseProps}
        cameraOn={false}
        localAvatarUrl="data:image/jpeg;base64,LOCAL_AVATAR"
        remotePeers={[
          { id: 'peer-2', name: 'Kakashi', cameraOn: false, micOn: true, avatarUrl: 'data:image/jpeg;base64,REMOTE_AVATAR' },
        ]}
      />
    );

    const localImg = screen.getByTestId('meet-local-avatar-img');
    expect(localImg).toHaveAttribute('src', 'data:image/jpeg;base64,LOCAL_AVATAR');

    const remoteImg = screen.getByTestId('meet-peer-avatar-img-peer-2');
    expect(remoteImg).toHaveAttribute('src', 'data:image/jpeg;base64,REMOTE_AVATAR');
  });

  it('deve aplicar classe is-solo com 1 participante e is-multi com mais participantes ou compartilhamento de tela', () => {
    const { rerender } = render(<MeetStageGrid {...baseProps} />);
    const stageGrid = screen.getByTestId('meet-grid-stage');
    expect(stageGrid.className).toContain('is-solo');
    expect(stageGrid.className).not.toContain('is-multi');

    rerender(
      <MeetStageGrid
        {...baseProps}
        remotePeers={[{ id: 'peer-2', name: 'Kakashi', cameraOn: true, micOn: true, stream: { id: 's-2' } }]}
      />
    );
    expect(stageGrid.className).toContain('is-multi');
    expect(stageGrid.className).not.toContain('is-solo');

    rerender(
      <MeetStageGrid
        {...baseProps}
        isSharingScreen={true}
        screenStream={{ id: 'screen-local' }}
      />
    );
    expect(stageGrid.className).toContain('is-multi');
    const screenVideo = screen.getByTestId('meet-screenshare-tile').querySelector('video');
    expect(screenVideo.className).toContain('meet-tile-screenshare');
  });

  it('deve manter áudio remoto ativo sem vídeo quando câmera está desligada e remover vídeo ao parar compartilhamento', () => {
    const attachStream = vi.fn();
    const remoteStream = { id: 'stream-remote-audio' };

    const { rerender } = render(
      <MeetStageGrid
        {...baseProps}
        attachStream={attachStream}
        remotePeers={[
          { id: 'peer-2', name: 'Fernandes', cameraOn: false, micOn: true, isSharingScreen: false, stream: remoteStream },
        ]}
      />
    );

    expect(screen.getByTestId('meet-peer-audio-peer-2')).toBeInTheDocument();
    expect(screen.queryByTestId('meet-peer-video-peer-2')).toBeNull();
    expect(attachStream).toHaveBeenCalledWith(expect.any(HTMLElement), remoteStream);

    // Participante inicia compartilhamento de tela -> vídeo aparece
    rerender(
      <MeetStageGrid
        {...baseProps}
        attachStream={attachStream}
        remotePeers={[
          { id: 'peer-2', name: 'Fernandes', cameraOn: false, micOn: true, isSharingScreen: true, stream: remoteStream },
        ]}
      />
    );
    expect(screen.getByTestId('meet-peer-video-peer-2')).toBeInTheDocument();
    expect(screen.getByTestId('meet-peer-audio-peer-2')).toBeInTheDocument();

    // Participante para compartilhamento de tela -> vídeo desmonta imediatamente e áudio continua
    rerender(
      <MeetStageGrid
        {...baseProps}
        attachStream={attachStream}
        remotePeers={[
          { id: 'peer-2', name: 'Fernandes', cameraOn: false, micOn: true, isSharingScreen: false, stream: remoteStream },
        ]}
      />
    );
    expect(screen.queryByTestId('meet-peer-video-peer-2')).toBeNull();
    expect(screen.getByTestId('meet-peer-audio-peer-2')).toBeInTheDocument();
  });

  it('deve exibir reações flutuantes no tile do participante local e remoto', () => {
    render(
      <MeetStageGrid
        {...baseProps}
        remotePeers={[{ id: 'peer-2', name: 'Fernandes', cameraOn: false, micOn: true }]}
        tileReactions={{
          'local-1': [{ id: 'r-1', emoji: '💖', offsetX: 30 }],
          'peer-2': [{ id: 'r-2', emoji: '🎉', offsetX: 55 }],
        }}
      />
    );

    expect(screen.getByTestId('tile-reaction-local')).toHaveTextContent('💖');
    expect(screen.getByTestId('tile-reaction-peer-2')).toHaveTextContent('🎉');
  });

  it('deve aplicar is-maximized mantendo meet-tile-video ao maximizar câmera de participante', () => {
    render(
      <MeetStageGrid
        {...baseProps}
        remotePeers={[{ id: 'peer-2', name: 'Fernandes', cameraOn: true, micOn: true, stream: { id: 's-2' } }]}
      />
    );

    const localTile = screen.getByTestId('meet-local-participant-tile');
    fireEvent.click(screen.getByTestId('btn-maximize-local'));

    expect(localTile.className).toContain('is-maximized');
    expect(screen.getByTestId('meet-local-video').className).toContain('meet-tile-video');
  });

  it('deve exibir botão de maximizar mesmo em participante com câmera desligada e paginar o palco com 9 por página', () => {
    const manyPeers = Array.from({ length: 10 }, (_, i) => ({
      id: `peer-${i + 2}`,
      name: `Contato ${i + 2}`,
      cameraOn: false,
      micOn: false,
      stream: i >= 8 ? { id: `stream-${i + 2}` } : null,
    }));

    render(<MeetStageGrid {...baseProps} remotePeers={manyPeers} pageSize={9} />);

    // Botão de maximizar presente mesmo com câmera desligada
    const maxPeerBtn = screen.getByTestId('btn-maximize-peer-peer-2');
    expect(maxPeerBtn).toBeInTheDocument();

    // Página 1 de 2 (9 tiles visíveis: local + peer-2..peer-9; peer-10 e peer-11 na página 2)
    expect(screen.getByTestId('meet-stage-pagination')).toBeInTheDocument();
    expect(screen.getByTestId('stage-page-indicator')).toHaveTextContent('Página 1 de 2 • 11 na sala');
    expect(screen.getByTestId('meet-peer-peer-9')).toBeInTheDocument();
    expect(screen.queryByTestId('meet-peer-peer-10')).toBeNull();
    // Áudio de participantes na página 2 permanece ativo em segundo plano
    expect(screen.getByTestId('meet-offpage-audio-peer-10')).toBeInTheDocument();

    // Avança para Página 2
    fireEvent.click(screen.getByTestId('btn-stage-next-page'));
    expect(screen.getByTestId('stage-page-indicator')).toHaveTextContent('Página 2 de 2 • 11 na sala');
    expect(screen.getByTestId('meet-peer-peer-10')).toBeInTheDocument();
    expect(screen.getByTestId('meet-peer-peer-11')).toBeInTheDocument();
    expect(screen.queryByTestId('meet-local-participant-tile')).toBeNull();
  });

  it('deve priorizar participante falando (Active Speaker) na Página 1, aplicar is-speaking e variar cores dos avatares', () => {
    const manyPeers = Array.from({ length: 10 }, (_, i) => ({
      id: `peer-${i + 2}`,
      name: i === 0 ? 'Ana' : i === 1 ? 'Bruno' : `Contato ${i + 2}`,
      cameraOn: false,
      micOn: true,
    }));

    const { container } = render(
      <MeetStageGrid
        {...baseProps}
        remotePeers={manyPeers}
        speakingPeers={['peer-11']}
        pageSize={9}
      />
    );

    // peer-11 está falando, então sobe para Página 1 e recebe classe is-speaking
    const speakingTile = screen.getByTestId('meet-peer-peer-11');
    expect(speakingTile).toBeInTheDocument();
    expect(speakingTile.className).toContain('is-speaking');

    // Avatares sem foto têm cores distintas por nome
    const avatars = container.querySelectorAll('.meet-tile-avatar');
    const uniqueBackgrounds = new Set(Array.from(avatars).map((el) => el.style.background).filter(Boolean));
    expect(uniqueBackgrounds.size).toBeGreaterThan(1);
  });

  it('destaca no palco principal o participante em spotlight e exibe botão Devolver à plateia para moderadores', () => {
    const onClearSpotlight = vi.fn();
    render(
      <MeetStageGrid
        {...baseProps}
        canModerate={true}
        remotePeers={[
          { id: 'peer-1', name: 'João', cameraOn: true, micOn: false },
          { id: 'peer-2', name: 'Helena', cameraOn: true, micOn: true },
        ]}
        spotlightPeerId="peer-2"
        onClearSpotlight={onClearSpotlight}
      />
    );

    expect(screen.getByTestId('spotlight-active-banner')).toHaveTextContent('Helena');
    expect(screen.getByTestId('meet-peer-peer-2').className).toContain('is-maximized');

    fireEvent.click(screen.getByTestId('btn-clear-spotlight'));
    expect(onClearSpotlight).toHaveBeenCalledTimes(1);
  });
});
