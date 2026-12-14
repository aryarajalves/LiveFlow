import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockConnect = vi.fn().mockResolvedValue(undefined);
const mockDisconnect = vi.fn();
const mockOn = vi.fn();
const mockPublishTrack = vi.fn().mockResolvedValue({ track: { id: 'pub' } });
const mockUnpublishTrack = vi.fn().mockResolvedValue(undefined);

vi.mock('livekit-client', () => {
  class MockRoom {
    constructor() {
      this.remoteParticipants = new Map();
      this.localParticipant = {
        publishTrack: mockPublishTrack,
        unpublishTrack: mockUnpublishTrack,
      };
    }
    on = mockOn;
    connect = mockConnect;
    disconnect = mockDisconnect;
  }

  return {
    Room: MockRoom,
    RoomEvent: {
      TrackSubscribed: 'trackSubscribed',
      TrackUnsubscribed: 'trackUnsubscribed',
      ParticipantDisconnected: 'participantDisconnected',
      ActiveSpeakersChanged: 'activeSpeakersChanged',
    },
    Track: {
      Source: { Camera: 'camera', Microphone: 'microphone', ScreenShare: 'screen_share' },
    },
  };
});

import useLiveKitMedia from './useLiveKitMedia';

describe('useLiveKitMedia (LiveKit SFU com fallback P2P)', () => {
  let fetchSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('deve manter livekitActive=false quando o backend informar fallback P2P (enabled=false)', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ enabled: false, url: null, token: null }),
    });

    const { result } = renderHook(() =>
      useLiveKitMedia({ slug: 'sala-teste', peerId: 'peer-1', userName: 'Naruto', localStream: null })
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/webinars/public/sala-teste/livekit-token',
        expect.objectContaining({ method: 'POST' })
      );
    });

    expect(result.current.livekitActive).toBe(false);
    expect(mockConnect).not.toHaveBeenCalled();
  });

  it('deve conectar ao LiveKit SFU quando enabled=true e desconectar ao desmontar', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        enabled: true,
        url: 'ws://localhost:7880',
        token: 'jwt-livekit-token',
      }),
    });

    const { result, unmount } = renderHook(() =>
      useLiveKitMedia({ slug: 'sala-100', peerId: 'peer-1', userName: 'Naruto', localStream: null })
    );

    await waitFor(() => {
      expect(mockConnect).toHaveBeenCalledWith('ws://localhost:7880', 'jwt-livekit-token');
      expect(result.current.livekitActive).toBe(true);
    });

    act(() => {
      unmount();
    });

    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });
});
