import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetWaitingRoomScreen from './MeetWaitingRoomScreen';
import MeetParticipantsModal from './MeetParticipantsModal';

describe('Sala de Espera (Waiting Room) do LiveFlow Meet', () => {
  it('exibe tela de espera para participante aguardando aprovação e tela de recusa quando negado', () => {
    const onLeave = vi.fn();
    const { rerender } = render(
      <MeetWaitingRoomScreen title="Call VIP" status="waiting" userName="João" onLeave={onLeave} />
    );

    expect(screen.getByTestId('meet-waiting-room-screen')).toBeInTheDocument();
    expect(screen.getByText('Você está na Sala de Espera')).toBeInTheDocument();
    expect(screen.getByTestId('waiting-room-spinner')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-leave-waiting-room'));
    expect(onLeave).toHaveBeenCalledTimes(1);

    rerender(<MeetWaitingRoomScreen title="Call VIP" status="rejected" userName="João" onLeave={onLeave} />);
    expect(screen.getByText('Entrada não autorizada')).toBeInTheDocument();
  });

  it('exibe fila da Sala de Espera no MeetParticipantsModal para moderadores e aciona Liberar / Recusar / Liberar Todos', () => {
    const onAdmit = vi.fn();
    const onAdmitAll = vi.fn();
    const onReject = vi.fn();

    render(
      <MeetParticipantsModal
        isOpen={true}
        onClose={vi.fn()}
        localUser={{ name: 'Aryaraj', phone: '+5585999', micOn: true, handRaised: false }}
        remotePeers={[]}
        isLocalAdmin={true}
        isSuperAdmin={true}
        waitingPeers={[
          { peer_id: 'w-1', user_name: 'Maria', phone: '+5511999' },
          { peer_id: 'w-2', user_name: 'Carlos', phone: '+5521888' },
        ]}
        onAdmitWaitingPeer={onAdmit}
        onAdmitAllWaiting={onAdmitAll}
        onRejectWaitingPeer={onReject}
      />
    );

    expect(screen.getByTestId('section-waiting-room')).toBeInTheDocument();
    expect(screen.getByTestId('waiting-peer-w-1')).toHaveTextContent('Maria');

    fireEvent.click(screen.getByTestId('btn-admit-w-1'));
    expect(onAdmit).toHaveBeenCalledWith('w-1');

    fireEvent.click(screen.getByTestId('btn-reject-w-2'));
    expect(onReject).toHaveBeenCalledWith('w-2');

    fireEvent.click(screen.getByTestId('btn-admit-all-waiting'));
    expect(onAdmitAll).toHaveBeenCalledTimes(1);
  });
});
