import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import MeetVideoInjectionModal from './MeetVideoInjectionModal';
import MeetInjectedVideoOverlay from './MeetInjectedVideoOverlay';

describe('Injeção de Vídeos Gravados no LiveFlow Meet', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('permite upload direto de arquivo de vídeo para o Backblaze B2 e dispara onStartVideo', async () => {
    const onStartVideo = vi.fn();
    localStorage.setItem('auth_token', 'jwt-admin');
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        upload_url: 'https://s3.b2.example.com/presigned-put',
        public_url: 'https://cdn.b2.example.com/depoimento-real.mp4',
        s3_key: 'hotwebinar/videos/depoimento-real.mp4',
      }),
    });

    const originalXhr = global.XMLHttpRequest;
    class MockXHR {
      constructor() {
        this.upload = {};
        this.status = 200;
      }
      open() {}
      setRequestHeader() {}
      send() {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 });
        this.onload?.();
      }
    }
    global.XMLHttpRequest = MockXHR;

    try {
      render(<MeetVideoInjectionModal isOpen={true} slug="call-teste" onClose={vi.fn()} onStartVideo={onStartVideo} />);

      const file = new File(['video-bytes'], 'depoimento-real.mp4', { type: 'video/mp4' });
      fireEvent.change(screen.getByTestId('input-injected-video-file'), { target: { files: [file] } });

      expect(await screen.findByTestId('video-injection-upload-done')).toHaveTextContent('depoimento-real.mp4');
      expect(screen.getByTestId('input-injected-video-title')).toHaveValue('depoimento-real');

      fireEvent.click(screen.getByTestId('btn-start-injected-video'));
      await waitFor(() => {
        expect(onStartVideo).toHaveBeenCalledWith({
          videoUrl: 'https://cdn.b2.example.com/depoimento-real.mp4',
          title: 'depoimento-real',
        });
      });
    } finally {
      global.XMLHttpRequest = originalXhr;
    }
  });

  it('valida URL opcional e dispara onStartVideo no MeetVideoInjectionModal', () => {
    const onStartVideo = vi.fn();
    render(<MeetVideoInjectionModal isOpen={true} onClose={vi.fn()} onStartVideo={onStartVideo} />);

    // Abre o campo opcional de URL
    fireEvent.click(screen.getByTestId('btn-toggle-injected-video-url'));

    // URL inválida exibe erro e não dispara
    fireEvent.change(screen.getByTestId('input-injected-video-url'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByTestId('btn-start-injected-video'));
    expect(onStartVideo).not.toHaveBeenCalled();

    // URL válida dispara normalmente
    fireEvent.change(screen.getByTestId('input-injected-video-url'), { target: { value: 'https://cdn.example.com/depoimento.mp4' } });
    fireEvent.change(screen.getByTestId('input-injected-video-title'), { target: { value: 'Depoimento Ana' } });
    fireEvent.click(screen.getByTestId('btn-start-injected-video'));

    expect(onStartVideo).toHaveBeenCalledWith({
      videoUrl: 'https://cdn.example.com/depoimento.mp4',
      title: 'Depoimento Ana',
    });
  });

  it('renderiza player sincronizado no MeetInjectedVideoOverlay e permite encerrar vídeo como moderador', () => {
    const onStop = vi.fn();
    render(
      <MeetInjectedVideoOverlay
        injectedVideo={{ videoUrl: 'https://cdn.example.com/demo.mp4', title: 'Case de Sucesso', startedAtMs: Date.now() }}
        canModerate={true}
        onStop={onStop}
      />
    );

    expect(screen.getByTestId('meet-injected-video-overlay')).toBeInTheDocument();
    expect(screen.getByText('Case de Sucesso')).toBeInTheDocument();
    expect(screen.getByTestId('meet-injected-video-player')).toHaveAttribute('src', 'https://cdn.example.com/demo.mp4');

    fireEvent.click(screen.getByTestId('btn-stop-injected-video'));
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
