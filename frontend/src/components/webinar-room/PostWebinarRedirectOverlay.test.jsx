import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import PostWebinarRedirectOverlay from './PostWebinarRedirectOverlay';

describe('PostWebinarRedirectOverlay (Redirecionamento Pós-Live)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('exibe contagem regressiva ao fim do vídeo e executa redirecionamento ao zerar', () => {
    vi.useFakeTimers();
    const onRedirect = vi.fn();

    render(
      <PostWebinarRedirectOverlay
        videoEnded={true}
        redirectConfig={{
          enabled: true,
          url: 'https://pay.hotmart.com/oferta-especial',
          delay_seconds: 3,
          message: 'Obrigado por assistir! Indo para a oferta...',
        }}
        onRedirect={onRedirect}
      />
    );

    expect(screen.getByTestId('post-webinar-redirect-modal')).toBeInTheDocument();
    expect(screen.getByTestId('post-webinar-redirect-countdown')).toHaveTextContent('Redirecionando em 3s...');
    expect(screen.getByTestId('btn-go-post-redirect-now')).toHaveAttribute('href', 'https://pay.hotmart.com/oferta-especial');

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onRedirect).toHaveBeenCalledWith('https://pay.hotmart.com/oferta-especial');
  });

  it('permite cancelar o redirecionamento clicando em Ficar na sala e bloqueia URLs inseguras', () => {
    vi.useFakeTimers();
    const onRedirect = vi.fn();

    const { rerender } = render(
      <PostWebinarRedirectOverlay
        videoEnded={true}
        redirectConfig={{ enabled: true, url: 'javascript:alert(1)', delay_seconds: 2 }}
        onRedirect={onRedirect}
      />
    );
    // URL javascript: não deve abrir o overlay nem redirecionar
    expect(screen.queryByTestId('post-webinar-redirect-modal')).not.toBeInTheDocument();

    rerender(
      <PostWebinarRedirectOverlay
        videoEnded={true}
        redirectConfig={{ enabled: true, url: 'https://wa.me/5511999998888', delay_seconds: 5 }}
        onRedirect={onRedirect}
      />
    );
    expect(screen.getByTestId('post-webinar-redirect-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('btn-cancel-post-redirect'));
    expect(screen.queryByTestId('post-webinar-redirect-modal')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(onRedirect).not.toHaveBeenCalled();
  });
});
