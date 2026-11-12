import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useLiveMeetingWebRTC from './useLiveMeetingWebRTC';

describe('useLiveMeetingWebRTC Hook', () => {
  let mockWebSocketInstance;
  let sentMessages = [];

  beforeEach(() => {
    sentMessages = [];

    // Mock do WebSocket do navegador
    class MockWebSocket {
      static OPEN = 1;
      static CLOSED = 3;

      constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.OPEN;
        mockWebSocketInstance = this;
        setTimeout(() => {
          if (this.onopen) this.onopen();
        }, 10);
      }

      send(data) {
        sentMessages.push(JSON.parse(data));
      }

      close() {
        this.readyState = MockWebSocket.CLOSED;
        if (this.onclose) this.onclose();
      }
    }

    globalThis.WebSocket = MockWebSocket;
    window.WebSocket = MockWebSocket;

    function MockRTCPeerConnection() {
      return {
        addTrack: vi.fn(),
        getSenders: vi.fn().mockReturnValue([]),
        createOffer: vi.fn().mockResolvedValue({ type: 'offer', sdp: 'fake-offer' }),
        createAnswer: vi.fn().mockResolvedValue({ type: 'answer', sdp: 'fake-answer' }),
        setLocalDescription: vi.fn().mockResolvedValue(),
        setRemoteDescription: vi.fn().mockResolvedValue(),
        addIceCandidate: vi.fn().mockResolvedValue(),
        close: vi.fn(),
        signalingState: 'stable',
        connectionState: 'connected',
      };
    }

    globalThis.RTCPeerConnection = MockRTCPeerConnection;
    window.RTCPeerConnection = MockRTCPeerConnection;

    globalThis.RTCSessionDescription = vi.fn().mockImplementation((desc) => desc);
    window.RTCSessionDescription = globalThis.RTCSessionDescription;

    globalThis.RTCIceCandidate = vi.fn().mockImplementation((cand) => cand);
    window.RTCIceCandidate = globalThis.RTCIceCandidate;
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

    // Simula abertura do WebSocket
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(result.current.isConnected).toBe(true);
  });

  it('deve processar room_peers recebido do servidor e gerar ofertas para peers existentes', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      // Servidor envia lista com 1 participante já na chamada
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'room_peers',
          peers: [{ peer_id: 'peer-99', user_name: 'Hokage' }],
        }),
      });
      await new Promise((r) => setTimeout(r, 20));
    });

    // O hook deve ter enviado uma oferta para o peer-99
    const offerMsg = sentMessages.find((m) => m.type === 'offer' && m.to_peer === 'peer-99');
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
      mockWebSocketInstance.onmessage({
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
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-saiu',
          user_name: 'Visitante',
        }),
      });
    });

    expect(result.current.remotePeers).toHaveLength(1);

    await act(async () => {
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'peer_left',
          peer_id: 'peer-saiu',
        }),
      });
    });

    expect(result.current.remotePeers).toHaveLength(0);
  });

  it('deve enviar e receber mensagens de chat da reunião via WebSocket', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // Enviar mensagem própria
    act(() => {
      result.current.sendChatMessage('Olá pessoal, tudo bem?');
    });

    const sentChat = sentMessages.find((m) => m.type === 'chat_message');
    expect(sentChat).toBeDefined();
    expect(sentChat.text).toBe('Olá pessoal, tudo bem?');
    expect(result.current.chatMessages).toHaveLength(1);
    expect(result.current.chatMessages[0].isMe).toBe(true);

    // Receber mensagem remota
    await act(async () => {
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'chat_message',
          user_name: 'Hokage',
          text: 'Tudo ótimo por aqui!',
          timestamp: Date.now(),
        }),
      });
    });

    expect(result.current.chatMessages).toHaveLength(2);
    expect(result.current.chatMessages[1].authorName).toBe('Hokage');
    expect(result.current.chatMessages[1].isMe).toBe(false);
  });

  it('deve sincronizar levantar e abaixar a mão via sinalização de WebSocket', async () => {
    const onHandToast = vi.fn();
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
        onHandRaisedToast: onHandToast,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(result.current.isLocalHandRaised).toBe(false);

    // Levantar a mão localmente
    act(() => {
      result.current.toggleLocalHandRaised();
    });

    expect(result.current.isLocalHandRaised).toBe(true);
    const handRaisedMsg = sentMessages.find((m) => m.type === 'hand_raise' && m.is_raised === true);
    expect(handRaisedMsg).toBeDefined();

    // Simula entrada de um peer
    await act(async () => {
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-participante',
          user_name: 'Lucas Trader',
        }),
      });
    });

    // Simula evento de peer levantando a mão
    await act(async () => {
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'hand_raise',
          from_peer: 'peer-participante',
          is_raised: true,
        }),
      });
    });

    expect(result.current.remotePeers[0].isHandRaised).toBe(true);
    expect(onHandToast).toHaveBeenCalledWith('Lucas Trader');

    // Abaixar a mão do peer (pelo admin)
    act(() => {
      result.current.lowerPeerHand('peer-participante');
    });

    const lowerMsg = sentMessages.find((m) => m.type === 'hand_raise' && m.to_peer === 'peer-participante' && m.is_raised === false);
    expect(lowerMsg).toBeDefined();
    expect(result.current.remotePeers[0].isHandRaised).toBe(false);
  });

  it('deve permitir promover peer a Admin e refletir no estado', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'SuperAdmin',
        localStream: null,
        initialIsAdmin: true,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-convidado',
          user_name: 'Convidado VIP',
        }),
      });
    });

    expect(result.current.isLocalAdmin).toBe(true);
    expect(result.current.remotePeers[0].isAdmin).toBe(false);

    // Promover participante a Admin
    act(() => {
      result.current.promotePeerToAdmin('peer-convidado', true);
    });

    const promoMsg = sentMessages.find((m) => m.type === 'admin_role' && m.to_peer === 'peer-convidado');
    expect(promoMsg).toBeDefined();
    expect(promoMsg.is_admin).toBe(true);
    expect(result.current.remotePeers[0].isAdmin).toBe(true);
  });

  it('deve gerenciar silenciamento e solicitação de ativação de microfone por moderadores', async () => {
    const onMute = vi.fn();
    const onUnmuteReq = vi.fn();

    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Aryaraj Alves',
        localStream: null,
        onModeratorMute: onMute,
        onModeratorUnmuteRequest: onUnmuteReq,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-tagarela',
          user_name: 'Participante Barulhento',
        }),
      });
    });

    // Moderador muta peer remoto
    act(() => {
      result.current.muteRemotePeer('peer-tagarela');
    });

    const muteMsg = sentMessages.find((m) => m.type === 'moderator_mute' && m.to_peer === 'peer-tagarela');
    expect(muteMsg).toBeDefined();
    expect(result.current.remotePeers[0].isMuted).toBe(true);

    // Moderador solicita que o participante ative o microfone
    act(() => {
      result.current.requestUnmuteRemotePeer('peer-tagarela');
    });

    const reqMsg = sentMessages.find((m) => m.type === 'moderator_unmute_request' && m.to_peer === 'peer-tagarela');
    expect(reqMsg).toBeDefined();

    // Simula receber ordem de mutar vinda do moderador
    await act(async () => {
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'moderator_mute',
          moderator_name: 'Admin Boss',
        }),
      });
    });

    expect(onMute).toHaveBeenCalledWith('Admin Boss');

    // Simula receber pedido de ativar microfone vindo do moderador
    await act(async () => {
      mockWebSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'moderator_unmute_request',
          moderator_name: 'Admin Boss',
        }),
      });
    });

    expect(onUnmuteReq).toHaveBeenCalledWith('Admin Boss');
  });
});
