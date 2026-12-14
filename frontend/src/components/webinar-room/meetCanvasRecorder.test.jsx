import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createMeetingStageRecordingStream } from './meetCanvasRecorder';

describe('meetCanvasRecorder (Gravação Fiel do Palco + Áudio Mixado Contínuo)', () => {
  let originalGetContext;
  let originalCaptureStream;
  let originalAudioContext;
  let originalMediaStream;

  let mockCtx;
  let mockOscStop;
  let mockAudioClose;
  let mockCreateSource;

  beforeEach(() => {
    originalGetContext = HTMLCanvasElement.prototype.getContext;
    originalCaptureStream = HTMLCanvasElement.prototype.captureStream;
    originalAudioContext = window.AudioContext;
    originalMediaStream = globalThis.MediaStream;

    mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: '',
      textBaseline: '',
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arcTo: vi.fn(),
      closePath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      fillText: vi.fn(),
    };

    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx);
    HTMLCanvasElement.prototype.captureStream = vi.fn(() => {
      const tracks = [{ kind: 'video', stop: vi.fn() }];
      return {
        getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
        getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
        addTrack: (t) => tracks.push(t),
      };
    });

    globalThis.MediaStream = class MockMediaStream {
      constructor(tracks = []) {
        this._tracks = tracks;
      }
      getTracks() { return this._tracks; }
      getAudioTracks() { return this._tracks.filter((t) => t.kind === 'audio'); }
    };

    mockOscStop = vi.fn();
    mockAudioClose = vi.fn().mockResolvedValue(undefined);
    mockCreateSource = vi.fn(() => ({ connect: vi.fn() }));

    window.AudioContext = vi.fn().mockImplementation(function MockAudioCtx() {
      this.state = 'running';
      this.createMediaStreamDestination = () => ({
        stream: { getAudioTracks: () => [{ id: 'mixed-audio', kind: 'audio', readyState: 'live' }] },
      });
      this.createOscillator = () => ({ connect: vi.fn(), start: vi.fn(), stop: mockOscStop });
      this.createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
      this.createMediaStreamSource = mockCreateSource;
      this.close = mockAudioClose;
    });
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.captureStream = originalCaptureStream;
    window.AudioContext = originalAudioContext;
    globalThis.MediaStream = originalMediaStream;
  });

  it('deve desenhar todos os participantes do palco e priorizar tile maximizado quando houver', () => {
    const stage = document.createElement('div');
    const tile1 = document.createElement('div');
    tile1.className = 'meet-participant-tile';
    tile1.innerHTML = '<div class="meet-tile-avatar">FE</div><div class="meet-tile-label">Fernandes</div>';

    const tile2 = document.createElement('div');
    tile2.className = 'meet-participant-tile is-maximized';
    tile2.innerHTML = '<div class="meet-tile-avatar">NA</div><div class="meet-tile-label">Naruto</div>';

    stage.appendChild(tile1);
    stage.appendChild(tile2);

    const { stream, stopComposer } = createMeetingStageRecordingStream({
      stageElement: stage,
      containerElement: stage,
      cameraStream: null,
      screenStream: null,
      fallbackStream: null,
      userName: 'Fernandes',
    });

    expect(stream.getAudioTracks()).toHaveLength(1);
    // Com tile2 maximizado, apenas o rótulo Naruto deve ser desenhado no quadro
    expect(mockCtx.fillText).toHaveBeenCalledWith('Naruto', expect.any(Number), expect.any(Number));
    expect(mockCtx.fillText).not.toHaveBeenCalledWith('Fernandes', expect.any(Number), expect.any(Number));

    stopComposer();
    expect(mockOscStop).toHaveBeenCalled();
    expect(mockAudioClose).toHaveBeenCalled();
  });

  it('deve mixar áudio local (microfone) e áudio de participantes remotos (<audio>) sem duplicar', () => {
    const container = document.createElement('div');
    const stage = document.createElement('div');
    const tile = document.createElement('div');
    tile.className = 'meet-participant-tile';
    tile.innerHTML = '<div class="meet-tile-avatar">MA</div><div class="meet-tile-label">Marta</div>';
    const remoteAudio = document.createElement('audio');
    remoteAudio.srcObject = {
      getAudioTracks: () => [{ id: 'remote-track-1', kind: 'audio', readyState: 'live' }],
    };
    stage.appendChild(tile);
    container.appendChild(stage);
    container.appendChild(remoteAudio);

    const localMicStream = {
      getAudioTracks: () => [{ id: 'local-mic-1', kind: 'audio', readyState: 'live' }],
    };

    const { stream, stopComposer } = createMeetingStageRecordingStream({
      stageElement: stage,
      containerElement: container,
      cameraStream: localMicStream,
      screenStream: null,
      fallbackStream: localMicStream,
      userName: 'Fernandes',
    });

    expect(mockCreateSource).toHaveBeenCalledTimes(2);
    expect(stream.getAudioTracks()[0].id).toBe('mixed-audio');

    stopComposer();
  });
});
