import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useLiveMeetingWebRTC from './useLiveMeetingWebRTC';
import { setupWebRTCMocks } from './webrtcTestMocks';

describe('useLiveMeetingWebRTC Hook (Chat, Histórico e Moderação)', () => {
  let getWs;
  let getSentMessages;

  beforeEach(() => {
    ({ getWs, getSentMessages } = setupWebRTCMocks());
  });

  afterEach(() => {
    vi.clearAllMocks();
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

    act(() => {
      result.current.sendChatMessage('Olá pessoal, tudo bem?');
    });

    const sentChat = getSentMessages().find((m) => m.type === 'chat_message');
    expect(sentChat).toBeDefined();
    expect(sentChat.text).toBe('Olá pessoal, tudo bem?');
    expect(result.current.chatMessages).toHaveLength(1);
    expect(result.current.chatMessages[0].isMe).toBe(true);

    await act(async () => {
      getWs().onmessage({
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

    act(() => {
      result.current.toggleLocalHandRaised();
    });

    expect(result.current.isLocalHandRaised).toBe(true);
    expect(getSentMessages().find((m) => m.type === 'hand_raise' && m.is_raised === true)).toBeDefined();

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-participante',
          user_name: 'Lucas Trader',
        }),
      });
    });

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'hand_raise',
          from_peer: 'peer-participante',
          is_raised: true,
        }),
      });
    });

    expect(result.current.remotePeers[0].isHandRaised).toBe(true);
    expect(onHandToast).toHaveBeenCalledWith('Lucas Trader');

    act(() => {
      result.current.lowerPeerHand('peer-participante');
    });

    const lowerMsg = getSentMessages().find((m) => m.type === 'hand_raise' && m.to_peer === 'peer-participante' && m.is_raised === false);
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
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-convidado',
          user_name: 'Convidado VIP',
        }),
      });
    });

    expect(result.current.isLocalAdmin).toBe(true);
    expect(result.current.remotePeers[0].isAdmin).toBe(false);

    act(() => {
      result.current.promotePeerToAdmin('peer-convidado', true);
    });

    const promoMsg = getSentMessages().find((m) => m.type === 'admin_role' && m.to_peer === 'peer-convidado');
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
      getWs().onmessage({
        data: JSON.stringify({
          type: 'peer_joined',
          peer_id: 'peer-tagarela',
          user_name: 'Participante Barulhento',
        }),
      });
    });

    act(() => {
      result.current.muteRemotePeer('peer-tagarela');
    });

    expect(getSentMessages().find((m) => m.type === 'moderator_mute' && m.to_peer === 'peer-tagarela')).toBeDefined();
    expect(result.current.remotePeers[0].isMuted).toBe(true);

    act(() => {
      result.current.requestUnmuteRemotePeer('peer-tagarela');
    });

    expect(getSentMessages().find((m) => m.type === 'moderator_unmute_request' && m.to_peer === 'peer-tagarela')).toBeDefined();

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'moderator_mute',
          moderator_name: 'Admin Boss',
        }),
      });
    });
    expect(onMute).toHaveBeenCalledWith('Admin Boss');

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'moderator_unmute_request',
          moderator_name: 'Admin Boss',
        }),
      });
    });
    expect(onUnmuteReq).toHaveBeenCalledWith('Admin Boss');
  });

  it('deve isolar o chat exclusivo de admins: apenas admin/dono envia e recebe admin_chat_message', async () => {
    const { result: adminHook } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Dono da Sala',
        localStream: null,
        initialIsAdmin: true,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    act(() => {
      adminHook.current.sendAdminChatMessage('Aviso interno dos admins');
    });

    expect(adminHook.current.adminChatMessages).toHaveLength(1);
    expect(adminHook.current.adminChatMessages[0].text).toBe('Aviso interno dos admins');
    expect(getSentMessages().some((m) => m.type === 'admin_chat_message' && m.text === 'Aviso interno dos admins')).toBe(true);

    const { result: guestHook } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'reuniao-teste',
        userName: 'Convidado',
        localStream: null,
        initialIsAdmin: false,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
      getWs().onmessage({
        data: JSON.stringify({
          type: 'admin_chat_message',
          user_name: 'Dono da Sala',
          text: 'Segredo interno',
          timestamp: Date.now(),
        }),
      });
    });

    expect(guestHook.current.adminChatMessages).toHaveLength(0);
    act(() => {
      guestHook.current.sendAdminChatMessage('Tentativa indevida');
    });
    expect(guestHook.current.adminChatMessages).toHaveLength(0);
  });

  it('deve enviar end_meeting_for_all ao encerrar para todos e notificar ao receber meeting_ended_by_host', async () => {
    const onMeetingEndedByHost = vi.fn();
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'sala-encerrar',
        userName: 'SuperHost',
        localStream: null,
        onMeetingEndedByHost,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    act(() => {
      result.current.endMeetingForAll();
    });

    expect(getSentMessages().some((m) => m.type === 'end_meeting_for_all')).toBe(true);

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'meeting_ended_by_host',
          host_name: 'Aryaraj',
        }),
      });
    });

    expect(onMeetingEndedByHost).toHaveBeenCalledWith('Aryaraj');
  });

  it('deve controlar permissão de compartilhamento de tela para não-admin via screen_share_permission', async () => {
    const onScreenSharePermissionChanged = vi.fn();
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'sala-perm-tela',
        userName: 'Convidado',
        localStream: null,
        initialIsAdmin: false,
        onScreenSharePermissionChanged,
      })
    );

    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'room_peers',
          peers: [{ peer_id: 'host-1', user_name: 'Host', is_super_admin: true, is_admin: true, can_share_screen: true }],
          is_super_admin: false,
          is_admin: false,
          can_share_screen: false,
        }),
      });
    });

    expect(result.current.canShareScreen).toBe(false);

    await act(async () => {
      getWs().onmessage({
        data: JSON.stringify({
          type: 'screen_share_permission',
          target_peer: result.current.peerId,
          allowed: true,
        }),
      });
    });

    expect(result.current.canShareScreen).toBe(true);
    expect(onScreenSharePermissionChanged).toHaveBeenCalledWith(true);

    act(() => {
      result.current.setPeerScreenSharePermission('peer-x', true);
    });
    expect(getSentMessages().some((m) => m.type === 'screen_share_permission' && m.target_peer === 'peer-x' && m.allowed === true)).toBe(true);
  });

  it('deve carregar automaticamente o histórico de Chat Geral e Chat Admins ao entrar na sala', async () => {
    const { result } = renderHook(() =>
      useLiveMeetingWebRTC({
        slug: 'sala-historico',
        userName: 'Aryaraj',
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
          peers: [],
          is_super_admin: true,
          is_admin: true,
          chat_history: [
            { id: 'msg-1', authorName: 'Naruto', text: 'Oi de antes!', timestamp: 1732450000000, reactions: {} },
          ],
          admin_chat_history: [
            { id: 'adm-1', authorName: 'Aryaraj', text: 'Nota admin antiga', timestamp: 1732450005000, reactions: {} },
          ],
        }),
      });
    });

    expect(result.current.chatMessages).toHaveLength(1);
    expect(result.current.chatMessages[0].text).toBe('Oi de antes!');
    expect(result.current.adminChatMessages).toHaveLength(1);
    expect(result.current.adminChatMessages[0].isMe).toBe(true);
  });
});
