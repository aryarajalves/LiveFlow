import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetParticipantsModal from './MeetParticipantsModal';

describe('MeetParticipantsModal Component', () => {
  const localUser = {
    name: 'Dono da Sala',
    micOn: true,
    handRaised: false,
  };

  const remotePeers = Array.from({ length: 6 }, (_, i) => ({
    id: `peer-${i + 1}`,
    name: `Convidado ${i + 1}`,
    phone: `(11) 99999-000${i + 1}`,
    isAdmin: false,
    micOn: i % 2 === 0,
    handRaised: false,
  }));

  it('deve paginar a lista de participantes e navegar entre páginas', () => {
    render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={remotePeers}
        isSuperAdmin={true}
        pageSize={5}
      />
    );

    // Total de 7 participantes (1 local + 6 remotos) => 2 páginas
    expect(screen.getByText('Participantes (7)')).toBeInTheDocument();
    expect(screen.getByTestId('participants-page-indicator')).toHaveTextContent('Página 1 de 2');
    expect(screen.getByTestId('btn-participants-prev-page')).toBeDisabled();
    expect(screen.getByTestId('btn-participants-next-page')).not.toBeDisabled();

    // Página 1 exibe local + 4 primeiros remotos
    expect(screen.getByTestId('participant-row-local')).toBeInTheDocument();
    expect(screen.getByTestId('participant-row-peer-4')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-row-peer-5')).not.toBeInTheDocument();

    // Avança para página 2
    fireEvent.click(screen.getByTestId('btn-participants-next-page'));
    expect(screen.getByTestId('participants-page-indicator')).toHaveTextContent('Página 2 de 2');
    expect(screen.getByTestId('participant-row-peer-5')).toBeInTheDocument();
    expect(screen.getByTestId('participant-row-peer-6')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-row-local')).not.toBeInTheDocument();
    expect(screen.getByTestId('btn-participants-next-page')).toBeDisabled();

    // Volta para página 1
    fireEvent.click(screen.getByTestId('btn-participants-prev-page'));
    expect(screen.getByTestId('participants-page-indicator')).toHaveTextContent('Página 1 de 2');
    expect(screen.getByTestId('participant-row-local')).toBeInTheDocument();
  });

  it('deve exibir botões de mutar e pedir áudio apenas para admin, superadmin ou dono da sala', () => {
    const onMutePeer = vi.fn();
    const onRequestUnmutePeer = vi.fn();

    const { rerender } = render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={remotePeers.slice(0, 2)}
        isSuperAdmin={false}
        isLocalAdmin={false}
        onMutePeer={onMutePeer}
        onRequestUnmutePeer={onRequestUnmutePeer}
      />
    );

    // Convidado comum não vê botões de moderação
    expect(screen.queryByTestId('btn-mute-peer-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('btn-ask-unmute-peer-2')).not.toBeInTheDocument();
    expect(screen.queryByTestId('btn-toggle-admin-peer-1')).not.toBeInTheDocument();

    // Dono / Superadmin vê botões de silenciar e pedir áudio
    rerender(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={remotePeers.slice(0, 2)}
        isSuperAdmin={true}
        isLocalAdmin={false}
        onMutePeer={onMutePeer}
        onRequestUnmutePeer={onRequestUnmutePeer}
      />
    );

    const muteBtn = screen.getByTestId('btn-mute-peer-1');
    expect(muteBtn).toHaveTextContent('Mutar');
    fireEvent.click(muteBtn);
    expect(onMutePeer).toHaveBeenCalledWith('peer-1', 'Convidado 1');

    const unmuteBtn = screen.getByTestId('btn-ask-unmute-peer-2');
    expect(unmuteBtn).toHaveTextContent('Desmutar');
    fireEvent.click(unmuteBtn);
    expect(onRequestUnmutePeer).toHaveBeenCalledWith('peer-2', 'Convidado 2');
  });

  it('deve permitir apenas ao Super Admin promover/remover Admin apertando no participante ou no botão', () => {
    const onPromoteAdmin = vi.fn();

    const { rerender } = render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={remotePeers.slice(0, 2)}
        isSuperAdmin={false}
        isLocalAdmin={true}
        onPromoteAdmin={onPromoteAdmin}
      />
    );

    // Admin comum pode moderar áudio, mas NÃO pode promover outros a Admin
    expect(screen.getByTestId('btn-mute-peer-1')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-toggle-admin-peer-1')).not.toBeInTheDocument();

    // Super Admin pode promover apertando no participante ou no botão Tornar Admin
    rerender(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={remotePeers.slice(0, 2)}
        isSuperAdmin={true}
        isLocalAdmin={true}
        onPromoteAdmin={onPromoteAdmin}
      />
    );

    expect(screen.getByTestId('btn-toggle-admin-peer-1')).toBeInTheDocument();
    expect(screen.getByTestId('participant-phone-peer-1')).toHaveTextContent('(11) 99999-0001');
    fireEvent.click(screen.getByText('Convidado 1'));
    expect(screen.getByTestId('meet-mod-confirm-modal')).toBeInTheDocument();
    expect(onPromoteAdmin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('meet-mod-confirm-backdrop'));
    expect(screen.getByTestId('meet-mod-confirm-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('btn-confirm-mod-action'));
    expect(onPromoteAdmin).toHaveBeenCalledWith('peer-1', 'Convidado 1', true);
  });

  it('deve exibir o botão Passar Superadmin apenas para o Super Admin e acionar onTransferSuperAdmin após confirmação', () => {
    const onTransferSuperAdmin = vi.fn();

    render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={remotePeers.slice(0, 2)}
        isSuperAdmin={true}
        isLocalAdmin={true}
        onTransferSuperAdmin={onTransferSuperAdmin}
      />
    );

    const transferBtn = screen.getByTestId('btn-transfer-superadmin-peer-1');
    expect(transferBtn).toBeInTheDocument();
    fireEvent.click(transferBtn);
    expect(screen.getByTestId('meet-mod-confirm-modal')).toBeInTheDocument();
    expect(onTransferSuperAdmin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('btn-confirm-mod-action'));
    expect(onTransferSuperAdmin).toHaveBeenCalledWith('peer-1', 'Convidado 1');
  });

  it('deve permitir ao Admin/Superadmin liberar ou bloquear compartilhamento de tela após confirmação', () => {
    const onToggleScreenSharePermission = vi.fn();

    render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={[{ id: 'peer-1', name: 'Convidado 1', isAdmin: false, canShareScreen: false }]}
        isSuperAdmin={true}
        isLocalAdmin={true}
        onToggleScreenSharePermission={onToggleScreenSharePermission}
      />
    );

    const toggleScreenBtn = screen.getByTestId('btn-toggle-screenshare-peer-1');
    expect(toggleScreenBtn).toHaveTextContent('Liberar Tela');
    fireEvent.click(toggleScreenBtn);
    expect(screen.getByTestId('meet-mod-confirm-modal')).toBeInTheDocument();
    expect(onToggleScreenSharePermission).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('btn-confirm-mod-action'));
    expect(onToggleScreenSharePermission).toHaveBeenCalledWith('peer-1', 'Convidado 1', true);
  });

  it('deve exibir botão Mutar Todos e mutar apenas participantes com microfone ligado', () => {
    const onMutePeer = vi.fn();
    const onToggleLocalMic = vi.fn();

    render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={[
          { id: 'peer-1', name: 'Naruto', micOn: true },
          { id: 'peer-2', name: 'Marta', micOn: false },
          { id: 'peer-3', name: 'Mirela', micOn: true },
        ]}
        isSuperAdmin={true}
        isLocalAdmin={true}
        onMutePeer={onMutePeer}
        onToggleLocalMic={onToggleLocalMic}
      />
    );

    fireEvent.click(screen.getByTestId('btn-mic-pill-local'));
    expect(onToggleLocalMic).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('btn-mute-all-participants'));
    expect(onMutePeer).toHaveBeenCalledTimes(2);
    expect(onMutePeer).toHaveBeenCalledWith('peer-1', 'Naruto');
    expect(onMutePeer).toHaveBeenCalledWith('peer-3', 'Mirela');
  });

  it('permite ao moderador colocar um participante no palco e devolvê-lo à plateia em 1 clique', () => {
    const onSpotlightPeer = vi.fn();
    const { rerender } = render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={[{ id: 'peer-1', name: 'Helena', micOn: false }]}
        isSuperAdmin={true}
        isLocalAdmin={true}
        spotlightPeerId={null}
        onSpotlightPeer={onSpotlightPeer}
      />
    );

    const btnPut = screen.getByTestId('btn-spotlight-peer-1');
    expect(btnPut).toHaveTextContent('Colocar no Palco');
    fireEvent.click(btnPut);
    expect(onSpotlightPeer).toHaveBeenCalledWith('peer-1', 'Helena');

    rerender(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={localUser}
        remotePeers={[{ id: 'peer-1', name: 'Helena', micOn: true }]}
        isSuperAdmin={true}
        isLocalAdmin={true}
        spotlightPeerId="peer-1"
        onSpotlightPeer={onSpotlightPeer}
      />
    );

    const btnRemove = screen.getByTestId('btn-unspotlight-peer-1');
    expect(btnRemove).toHaveTextContent('Tirar do Palco');
    fireEvent.click(btnRemove);
    expect(onSpotlightPeer).toHaveBeenLastCalledWith(null, 'Helena');
  });
});
