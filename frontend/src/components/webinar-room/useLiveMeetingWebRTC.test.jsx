import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useLiveMeetingWebRTC from './useLiveMeetingWebRTC';
import { setupWebRTCMocks } from './webrtcTestMocks';

describe('useLiveMeetingWebRTC Hook (Conexão, Peers e Mídia)', () => {
  let getWs;
  let getSentMessages;

  beforeEach(() => {
    ({ getWs, getSentMessages } = setupWebRTCMocks());
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('deve conectar ao WebSocket da sala e registrar peer_id e nome', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
      })
    );

    expect(result.current.peerId).toBeDefined();
    expect(result.current.remotePeers).toEqual([]);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(result.current.isConnected).toBe(true);
  });

  it('deve processar room_peers recebido do servidor e gerar ofertas para peers existentes', async () => {
    renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      getWs().onmessage({
        data: JSON.stringify({
          type: 'room_peers',
          peers: [{ peer_id: 'peer-99', user_name: 'Hokage' }],
        }),
      });
      await new Promise((r) => setTimeout(r, 20));
    });

    const offerMsg = getSentMessages().find((m) => m.type === 'offer' && m.to_peer === 'peer-99');
    expect(offerMsg).toBeDefined();
    expect(offerMsg.sdp).toEqual({ type: 'offer', sdp: 'fake-offer' });
  });

  it('deve adicionar novo peer quando receber evento peer_joined', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-novo',
          user_name: 'Participante Convidado',
        }),
      });
    });

    expect(result.current.remotePeers).toHaveLength(1);
    expect(result.current.remotePeers[0].id).toBe('peer-novo');
    expect(result.current.remotePeers[0].name).toBe('Participante Convidado');
  });

  it('deve remover peer da lista quando receber evento peer_left', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-saiu',
          user_name: 'Visitante',
        }),
      });
    });

    expect(result.current.remotePeers).toHaveLength(1);

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_left',
          peer_id: 'peer-saiu',
        }),
      });
    });

    expect(result.current.remotePeers).toHaveLength(0);
  });

  it('deve notificar onConnectionError ao tentar enviar mensagem com WebSocket desconectado', async () => {
    const onConnectionError = vi.fn();

    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
        onConnectionError,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      getWs().close();
    });

    act(() => {
      result.current.sendChatMessage('Olá pessoal!');
    });

    expect(onConnectionError).toHaveBeenCalledWith(
      'Conexão com a sala indisponível. Recarregue a página para enviar mensagens.'
    );
    expect(result.current.chatMessages).toHaveLength(0);
  });

  it('deve sincronizar o estado e a trilha de compartilhamento de tela (screen_sharing) com os outros participantes', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-remoto',
          user_name: 'Naruto',
        }),
      });
      getWs().onmessage({
        data: JSON.stringify({
          type: 'media_state',
          from_peer: 'peer-remoto',
          camera_on: false,
          mic_on: true,
          screen_sharing: true,
        }),
      });
    });

    expect(result.current.remotePeers[0].isSharingScreen).toBe(true);

    act(() => {
      result.current.sendMediaState(false, true, true);
    });

    expect(getSentMessages().some((m) => m.type === 'media_state' && m.screen_sharing === true)).toBe(true);
  });

  it('deve receber avatar_url de participantes já conectados no room_peers mesmo sem ter logo local', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'sala-avatar-sync',
        userName: 'ConvidadoSemLogo',
        localAvatarUrl: '',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'room_peers',
          peers: [
            {
              peer_id: 'peer-com-logo',
              user_name: 'Aryaraj',
              avatar_url: 'data:image/jpeg;base64,LOGO_A',
              camera_on: false,
              mic_on: true,
            },
          ],
        }),
      });
    });

    expect(result.current.remotePeers).toHaveLength(1);
    expect(result.current.remotePeers[0].avatarUrl).toBe('data:image/jpeg;base64,LOGO_A');
    expect(result.current.remotePeers[0].cameraOn).toBe(false);
  });

  it('não deve fechar ou reabrir o WebSocket quando localStream for atualizado', async () => {
    const { rerender } = renderHook(
      ({ stream }) =>
        useLiveMeetingWebRTC({
          slug: 'sala-estavel',
          userName: 'Naruto',
          localStream: stream,
        }),
      { initialProps: { stream: null } }
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    const firstWs = getWs();
    const closeSpy = vi.spyOn(firstWs, 'close');

    const fakeStream = { getTracks: () => [] };
    rerender({ stream: fakeStream });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    expect(closeSpy).not.toHaveBeenCalled();
    expect(getWs()).toBe(firstWs);
  });

  it('deve manter privilégios de Admin e compartilhar tela quando initialIsAdmin for true e reconectar WebSocket após queda', async () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'sala-admin-reconecta',
        userName: 'Fernandes',
        localStream: null,
        initialIsAdmin: true,
      })
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
      getWs().onmessage({
        data: JSON.stringify({
          type: 'room_peers',
          peers: [{ peer_id: 'peer-1', user_name: 'Naruto' }],
          is_super_admin: false,
          is_admin: false,
          can_share_screen: false,
        }),
      });
    });

    expect(result.current.isLocalSuperAdmin).toBe(true);
    expect(result.current.isLocalAdmin).toBe(true);
    expect(result.current.canShareScreen).toBe(true);

    const firstWs = getWs();
    act(() => {
      firstWs.close();
    });

    expect(result.current.isConnected).toBe(false);
    expect(result.current.isReconnecting).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });

    expect(getWs()).not.toBe(firstWs);
    expect(result.current.isConnected).toBe(true);
    expect(result.current.isReconnecting).toBe(false);

    unmount();
    vi.useRealTimers();
  });
});
