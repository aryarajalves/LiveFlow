import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import usePeerConnectionsP2P from './usePeerConnectionsP2P';

describe('usePeerConnectionsP2P (Gerenciador P2P Modular)', () => {
  let closeMock;
  let originalRTC;

  beforeEach(() => {
    closeMock = vi.fn();
    originalRTC = window.RTCPeerConnection;
    window.RTCPeerConnection = vi.fn().mockImplementation(function MockRTC() {
      this.connectionState = 'connected';
      this.close = closeMock;
      this.addTrack = vi.fn();
      this.getSenders = () => [];
    });
  });

  afterEach(() => {
    window.RTCPeerConnection = originalRTC;
  });

  it('deve retornar null em getOrCreatePeerConnection quando disableP2PMedia for true e fechar conexões ao ativar', () => {
    const wsRef = { current: { readyState: 1, send: vi.fn() } };
    const peerNamesRef = { current: {} };
    const setRemotePeers = vi.fn();

    const { result, rerender } = renderHook(
      ({ disableP2P }) =>
        usePeerConnectionsP2P({
          localStream: null,
          disableP2PMedia: disableP2P,
          wsRef,
          peerNamesRef,
          setRemotePeers,
        }),
      { initialProps: { disableP2P: false } }
    );

    const pc = result.current.getOrCreatePeerConnection('peer-abc', 'Fernandes');
    expect(pc).not.toBeNull();
    expect(Object.keys(result.current.peerConnectionsRef.current)).toHaveLength(1);

    // Ativa modo SFU (disableP2PMedia = true) -> fecha conexões P2P existentes e bloqueia novas
    act(() => {
      rerender({ disableP2P: true });
    });

    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(Object.keys(result.current.peerConnectionsRef.current)).toHaveLength(0);
    expect(result.current.getOrCreatePeerConnection('peer-def', 'Novo')).toBeNull();
  });
});

describe('usePeerConnectionsP2P (Perfect Negotiation, ICE queue e Audio Stream)', () => {
  let lastPc;
  let origPC;
  let origMediaStream;

  beforeEach(() => {
    lastPc = null;
    origPC = window.RTCPeerConnection;
    origMediaStream = globalThis.MediaStream;
    globalThis.RTCSessionDescription = vi.fn().mockImplementation(function (d) { return d; });
    window.RTCSessionDescription = globalThis.RTCSessionDescription;
    globalThis.RTCIceCandidate = vi.fn().mockImplementation(function (c) { return c; });
    window.RTCIceCandidate = globalThis.RTCIceCandidate;

    globalThis.MediaStream = class MockMediaStream {
      constructor(tracks = []) {
        this._tracks = [...tracks];
      }
      getTracks() {
        return this._tracks;
      }
      addTrack(track) {
        this._tracks.push(track);
      }
    };

    function MockPC() {
      const pc = {
        signalingState: 'stable',
        connectionState: 'connected',
        remoteDescription: null,
        localDescription: null,
        addTrack: vi.fn(),
        getSenders: vi.fn().mockReturnValue([]),
        createOffer: vi.fn().mockResolvedValue({ type: 'offer', sdp: 'offer-sdp' }),
        createAnswer: vi.fn().mockResolvedValue({ type: 'answer', sdp: 'answer-sdp' }),
        setLocalDescription: vi.fn().mockImplementation(async (desc) => {
          pc.localDescription = desc;
          if (desc?.type === 'offer') pc.signalingState = 'have-local-offer';
          if (desc?.type === 'answer' || desc?.type === 'rollback') pc.signalingState = 'stable';
        }),
        setRemoteDescription: vi.fn().mockImplementation(async (desc) => {
          pc.remoteDescription = desc;
          if (desc?.type === 'answer') pc.signalingState = 'stable';
        }),
        addIceCandidate: vi.fn().mockResolvedValue(),
        close: vi.fn(),
      };
      lastPc = pc;
      return pc;
    }

    globalThis.RTCPeerConnection = MockPC;
    window.RTCPeerConnection = MockPC;
  });

  afterEach(() => {
    window.RTCPeerConnection = origPC;
    globalThis.RTCPeerConnection = origPC;
    globalThis.MediaStream = origMediaStream;
    vi.clearAllMocks();
  });

  it('enfileira ICE candidates antes do setRemoteDescription e drena após aplicar SDP', async () => {
    const wsRef = { current: { readyState: 1, send: vi.fn() } };
    const peerNamesRef = { current: {} };
    const setRemotePeers = vi.fn();

    const { result } = renderHook(() =>
      usePeerConnectionsP2P({
        localPeerId: 'peer-a',
        localStream: null,
        wsRef,
        peerNamesRef,
        setRemotePeers,
      })
    );

    act(() => {
      result.current.getOrCreatePeerConnection('peer-b', 'Usuário B');
    });

    await act(async () => {
      await result.current.handleIceCandidateMessage('peer-b', { candidate: 'cand-1' });
    });
    expect(lastPc.addIceCandidate).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.handleOfferMessage('peer-b', 'Usuário B', { type: 'offer', sdp: 'remote-offer' });
    });
    expect(lastPc.addIceCandidate).toHaveBeenCalledTimes(1);
    expect(wsRef.current.send).toHaveBeenCalled();
  });

  it('ignora answer duplicada quando signalingState já é stable', async () => {
    const wsRef = { current: { readyState: 1, send: vi.fn() } };
    const peerNamesRef = { current: {} };
    const setRemotePeers = vi.fn();

    const { result } = renderHook(() =>
      usePeerConnectionsP2P({
        localPeerId: 'peer-a',
        localStream: null,
        wsRef,
        peerNamesRef,
        setRemotePeers,
      })
    );

    act(() => {
      result.current.getOrCreatePeerConnection('peer-b', 'Usuário B');
    });

    await act(async () => {
      await result.current.handleAnswerMessage('peer-b', { type: 'answer', sdp: 'dup-answer' });
    });

    expect(lastPc.setRemoteDescription).not.toHaveBeenCalled();
  });

  it('preserva a track de áudio no mesmo MediaStream quando vídeo chega em ontrack separado', () => {
    const wsRef = { current: { readyState: 1, send: vi.fn() } };
    const peerNamesRef = { current: {} };
    let peersState = [];
    const setRemotePeers = vi.fn((updater) => {
      peersState = typeof updater === 'function' ? updater(peersState) : updater;
    });

    const { result } = renderHook(() =>
      usePeerConnectionsP2P({
        localPeerId: 'peer-a',
        localStream: null,
        wsRef,
        peerNamesRef,
        setRemotePeers,
      })
    );

    act(() => {
      const pc = result.current.getOrCreatePeerConnection('peer-b', 'Usuário B');
      pc.ontrack({ track: { id: 'audio-1', kind: 'audio' }, streams: [] });
      pc.ontrack({ track: { id: 'video-1', kind: 'video' }, streams: [] });
    });

    expect(peersState).toHaveLength(1);
    expect(peersState[0].stream.getTracks().map((t) => t.id)).toEqual(['audio-1', 'video-1']);
  });

  it('não remove o peer em disconnected temporário, apenas em failed', () => {
    const wsRef = { current: { readyState: 1, send: vi.fn() } };
    const peerNamesRef = { current: {} };
    let peersState = [{ id: 'peer-b', name: 'Usuário B', stream: null }];
    const setRemotePeers = vi.fn((updater) => {
      peersState = typeof updater === 'function' ? updater(peersState) : updater;
    });

    const { result } = renderHook(() =>
      usePeerConnectionsP2P({
        localPeerId: 'peer-a',
        localStream: null,
        wsRef,
        peerNamesRef,
        setRemotePeers,
      })
    );

    act(() => {
      const pc = result.current.getOrCreatePeerConnection('peer-b', 'Usuário B');
      pc.connectionState = 'disconnected';
      pc.onconnectionstatechange();
    });
    expect(peersState).toHaveLength(1);

    act(() => {
      lastPc.connectionState = 'failed';
      lastPc.onconnectionstatechange();
    });
    expect(peersState).toHaveLength(0);
  });
});
