import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import WebinarViewersCounter, { calculateAudienceTarget } from './WebinarViewersCounter';

describe('WebinarViewersCounter & Curva Dinâmica de Audiência', () => {
  it('calcula curva realista: começa no inicial, sobe até o pico, mantém no pitch e reduz suavemente no final', () => {
    const params = {
      totalDuration: 2700, // 45 min
      initialViewers: 25,
      peakViewers: 500,
      peakMinute: 15, // 900s
      offerTriggerSeconds: 1800, // 30 min
    };

    const atStart = calculateAudienceTarget({ ...params, currentTime: 0 });
    const atHalfRise = calculateAudienceTarget({ ...params, currentTime: 450 });
    const atPeak = calculateAudienceTarget({ ...params, currentTime: 900 });
    const duringPitch = calculateAudienceTarget({ ...params, currentTime: 1900 });
    const atEnd = calculateAudienceTarget({ ...params, currentTime: 2700 });

    expect(atStart).toBe(25);
    expect(atHalfRise).toBeGreaterThan(25);
    expect(atHalfRise).toBeLessThan(500);
    expect(atPeak).toBe(500);
    expect(duringPitch).toBeGreaterThanOrEqual(470);
    expect(atEnd).toBe(350); // 70% de 500
  });

  it('inicia o contador no valor inicial em 00:00 e não no pico máximo', () => {
    render(
      <WebinarViewersCounter
        audience={{ initial: 28, peak: 480, peakMinute: 18, totalDuration: 2700, offerTrigger: 1500 }}
        currentTime={0}
        isActive={true}
      />
    );

    expect(screen.getByTestId('webinar-viewers-counter')).toHaveTextContent('28 assistindo');
  });
});
