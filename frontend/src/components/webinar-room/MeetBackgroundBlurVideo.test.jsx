import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import MeetBackgroundBlurVideo from './MeetBackgroundBlurVideo';

describe('MeetBackgroundBlurVideo (Segmentação de Pessoa por IA MediaPipe)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('deve renderizar o vídeo original sem canvas quando blurEnabled for false', () => {
    render(
      <MeetBackgroundBlurVideo
        stream={null}
        blurEnabled={false}
        testId="meet-webcam-feed"
      />
    );

    expect(screen.getByTestId('meet-webcam-feed')).toBeInTheDocument();
    expect(screen.queryByTestId('meet-webcam-feed-blur-canvas')).not.toBeInTheDocument();
  });

  it('deve inicializar o MediaPipe SelfieSegmentation e renderizar o canvas de recorte quando blurEnabled for true', async () => {
    let capturedOnResults = null;
    const setOptionsMock = vi.fn();
    const closeMock = vi.fn();

    window.SelfieSegmentation = function MockSelfieSegmentation() {
      return {
        setOptions: setOptionsMock,
        onResults: (cb) => {
          capturedOnResults = cb;
        },
        send: vi.fn().mockResolvedValue(undefined),
        close: closeMock,
      };
    };

    const fakeStream = { getTracks: () => [] };
    render(
      <MeetBackgroundBlurVideo
        stream={fakeStream}
        blurEnabled={true}
        testId="meet-webcam-feed"
      />
    );

    const blurCanvas = screen.getByTestId('meet-webcam-feed-blur-canvas');
    expect(blurCanvas).toBeInTheDocument();
    expect(blurCanvas.style.objectFit).toBe('cover');

    await waitFor(() => {
      expect(setOptionsMock).toHaveBeenCalledWith({
        modelSelection: 1,
        selfieMode: false,
      });
      expect(typeof capturedOnResults).toBe('function');
    });
  });
});
