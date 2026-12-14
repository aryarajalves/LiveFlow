import { vi } from 'vitest';

/**
 * Configura mocks de WebSocket e RTCPeerConnection para os testes do useLiveMeetingWebRTC.
 */
export function setupWebRTCMocks() {
  let mockWebSocketInstance = null;
  const sentMessages = [];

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

  return {
    getWs: () => mockWebSocketInstance,
    getSentMessages: () => sentMessages,
  };
}
