import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import WebinarOfferCard from './WebinarOfferCard';

describe('WebinarOfferCard (Cronômetro Regressivo na Oferta)', () => {
  const baseOffer = {
    triggerTime: 60,
    title: 'Plano Pro',
    description: 'Oferta da live',
    originalPrice: 'R$ 997',
    promoPrice: 'R$ 497',
    buttonText: 'COMPRAR AGORA',
    checkoutUrl: 'https://pay.hotmart.com/demo',
    durationSeconds: 900,
    countdownLabel: 'Bônus especial expira em',
    hideWhenExpired: false,
    initialSpots: 12,
  };

  it('sincroniza o tempo restante com currentTime e exibe texto customizado', () => {
    render(<WebinarOfferCard offer={baseOffer} currentTime={120} />);
    // 900 - (120 - 60) = 840s = 14:00
    expect(screen.getByTestId('offer-countdown-value')).toHaveTextContent('Bônus especial expira em: 14:00');
    expect(screen.getByTestId('offer-countdown-value')).toHaveAttribute('data-urgent', 'false');
    expect(screen.getByTestId('offer-countdown-progress')).toBeInTheDocument();
  });

  it('ativa modo urgência quando faltam <= 120 segundos', () => {
    // 900 - (900 - 60) -> currentTime = 870 => elapsed = 810 => restante = 90s (01:30)
    render(<WebinarOfferCard offer={baseOffer} currentTime={870} />);
    const badge = screen.getByTestId('offer-countdown-value');
    expect(badge).toHaveTextContent('01:30');
    expect(badge).toHaveAttribute('data-urgent', 'true');
  });

  it('exibe badge expirado e bloqueia CTA quando hideWhenExpired=true e tempo zera', () => {
    render(
      <WebinarOfferCard
        offer={{ ...baseOffer, hideWhenExpired: true }}
        currentTime={1000}
      />
    );
    expect(screen.getByTestId('offer-expired-badge')).toHaveTextContent('Condição especial encerrada');
    expect(screen.getByTestId('offer-cta-expired')).toBeInTheDocument();
    expect(screen.queryByTestId('offer-cta-button')).not.toBeInTheDocument();
  });
});
