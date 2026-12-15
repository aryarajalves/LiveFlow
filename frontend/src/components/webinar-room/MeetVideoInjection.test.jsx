import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetVideoInjectionModal from './MeetVideoInjectionModal';
import MeetInjectedVideoOverlay from './MeetInjectedVideoOverlay';

describe('Injeção de Vídeos Gravados no LiveFlow Meet', () => {
  it('valida URL e dispara onStartVideo no MeetVideoInjectionModal', () => {
    const onStartVideo = vi.fn();
    render(<MeetVideoInjectionModal isOpen={true} onClose={vi.fn()} onStartVideo={onStartVideo} />);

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
