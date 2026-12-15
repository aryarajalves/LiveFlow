import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import ChatStickyAnnouncementBanner from './ChatStickyAnnouncementBanner';

describe('ChatStickyAnnouncementBanner (Anúncio Fixado no Chat)', () => {
  it('não exibe antes do minuto configurado e exibe com CTA seguro ao atingir o tempo', () => {
    const announcement = {
      enabled: true,
      text: 'Bônus especial liberado agora!',
      cta_label: 'Garantir vaga',
      cta_url: 'https://pay.hotmart.com/bonus',
      trigger_seconds: 300,
    };

    const { rerender } = render(
      <ChatStickyAnnouncementBanner announcement={announcement} currentTime={120} />
    );
    expect(screen.queryByTestId('chat-sticky-announcement')).not.toBeInTheDocument();

    rerender(<ChatStickyAnnouncementBanner announcement={announcement} currentTime={300} />);
    expect(screen.getByTestId('chat-sticky-announcement')).toBeInTheDocument();
    expect(screen.getByText('Bônus especial liberado agora!')).toBeInTheDocument();
    expect(screen.getByTestId('chat-sticky-announcement-cta')).toHaveAttribute('href', 'https://pay.hotmart.com/bonus');
  });

  it('bloqueia links inseguros (javascript:) no botão CTA', () => {
    render(
      <ChatStickyAnnouncementBanner
        announcement={{
          enabled: true,
          text: 'Aviso importante',
          cta_label: 'Clique',
          cta_url: 'javascript:alert(1)',
          trigger_seconds: 0,
        }}
        currentTime={10}
      />
    );

    expect(screen.getByTestId('chat-sticky-announcement')).toBeInTheDocument();
    expect(screen.queryByTestId('chat-sticky-announcement-cta')).not.toBeInTheDocument();
  });
});
