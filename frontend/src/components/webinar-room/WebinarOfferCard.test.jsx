import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import WebinarOfferCard, { calculateDynamicSpots } from './WebinarOfferCard';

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

  it('calcula escassez dinâmica no modo automático e por marcos programados', () => {
    // Modo automático sincronizado (20 -> 2 ao longo de 900s)
    expect(calculateDynamicSpots({ currentTime: 60, triggerTime: 60, durationSeconds: 900, initialSpots: 20, minSpots: 2 })).toBe(20);
    const mid = calculateDynamicSpots({ currentTime: 510, triggerTime: 60, durationSeconds: 900, initialSpots: 20, minSpots: 2 });
    expect(mid).toBeGreaterThan(2);
    expect(mid).toBeLessThan(20);
    expect(calculateDynamicSpots({ currentTime: 1200, triggerTime: 60, durationSeconds: 900, initialSpots: 20, minSpots: 2 })).toBe(2);

    // Modo marcos programados por minutagem
    const marks = [
      { offset_seconds: 120, spots: 12 },
      { offset_seconds: 300, spots: 3 },
    ];
    expect(calculateDynamicSpots({ currentTime: 80, triggerTime: 60, initialSpots: 20, minSpots: 2, spotsSchedule: marks })).toBe(20);
    expect(calculateDynamicSpots({ currentTime: 150, triggerTime: 60, initialSpots: 20, minSpots: 2, spotsSchedule: marks })).toBe(12);
    expect(calculateDynamicSpots({ currentTime: 350, triggerTime: 60, initialSpots: 20, minSpots: 2, spotsSchedule: marks })).toBe(3);
  });

  it('exibe micro-aviso quando vaga cai, destaque de urgência <= 3 e estado esgotado em 0', () => {
    const marks = [
      { offset_seconds: 100, spots: 3 },
      { offset_seconds: 200, spots: 0 },
    ];
    const offerWithMarks = { ...baseOffer, initialSpots: 10, minSpots: 0, spotsSchedule: marks };

    const { rerender } = render(<WebinarOfferCard offer={offerWithMarks} currentTime={60} />);
    expect(screen.getByTestId('offer-spots-alert')).toHaveTextContent('Restam apenas 10 vagas');

    // Avança para o marco de 3 vagas -> dispara micro-aviso e urgência
    rerender(<WebinarOfferCard offer={offerWithMarks} currentTime={110} />);
    expect(screen.getByTestId('offer-spots-alert')).toHaveAttribute('data-low-spots', 'true');
    expect(screen.getByTestId('offer-spots-alert')).toHaveTextContent('Últimas 3 vagas');
    expect(screen.getByTestId('offer-spot-filled-notice')).toHaveTextContent('7 vagas preenchidas agora');

    // Avança para o marco 0 -> vagas esgotadas
    rerender(<WebinarOfferCard offer={offerWithMarks} currentTime={210} />);
    expect(screen.getByTestId('offer-spots-sold-out')).toBeInTheDocument();
    expect(screen.getByTestId('offer-cta-expired')).toBeInTheDocument();
  });
});
