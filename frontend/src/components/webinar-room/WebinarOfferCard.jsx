import React, { useState, useEffect } from 'react';
import { ShoppingBag, Clock, Sparkles, Flame } from 'lucide-react';

export default function WebinarOfferCard({
  offer = {
    triggerTime: 10,
    title: 'Acesso VIP: Método LiveFlow Pro',
    description: 'Condição exclusiva liberada apenas para quem está ao vivo nesta sessão.',
    originalPrice: 'R$ 997,00',
    promoPrice: '12x de R$ 49,90 ou R$ 497 à vista',
    buttonText: 'QUERO APROVEITAR A OFERTA AGORA',
    checkoutUrl: 'https://pay.hotmart.com/demo',
    durationSeconds: 900, // 15 minutos de escassez
    initialSpots: 14,
  },
  currentTime = 0,
}) {
  const isTriggered = currentTime >= offer.triggerTime;
  const [secondsRemaining, setSecondsRemaining] = useState(offer.durationSeconds || 900);
  const [spotsRemaining, setSpotsRemaining] = useState(offer.initialSpots || 14);

  // Cronômetro regressivo da oferta
  useEffect(() => {
    if (!isTriggered) return;

    const interval = setInterval(() => {
      setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [isTriggered]);

  // Simulação de vagas diminuindo (gatilho de escassez dinâmico)
  useEffect(() => {
    if (!isTriggered) return;

    const spotsTimer = setInterval(() => {
      setSpotsRemaining((prev) => (prev > 3 ? prev - 1 : 3));
    }, 18000); // Reduz uma vaga a cada 18 segundos

    return () => clearInterval(spotsTimer);
  }, [isTriggered]);

  if (!isTriggered) {
    return null; // A oferta ainda não foi liberada pelo apresentador
  }

  const formatCountdown = (totalSecs) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="webinar-offer-card-container animate-fade-in" data-testid="webinar-offer-card">
      <div className="offer-header-banner">
        <div className="offer-badge-urgent">
          <Flame size={14} className="offer-flame-icon" />
          <span>OFERTA ESPECIAL DA LIVE</span>
        </div>
        <div className="offer-countdown-box" title="Tempo restante desta condição">
          <Clock size={13} />
          <span>Expira em: {formatCountdown(secondsRemaining)}</span>
        </div>
      </div>

      <div className="offer-content-body">
        <h4 className="offer-title">{offer.title}</h4>
        <p className="offer-description">{offer.description}</p>

        <div className="offer-pricing-box">
          <span className="offer-original-price">De {offer.originalPrice} por</span>
          <span className="offer-promo-price">{offer.promoPrice}</span>
        </div>

        <div className="offer-spots-alert">
          <Sparkles size={14} className="spots-sparkle-icon" />
          <span>Restam apenas <strong>{spotsRemaining} vagas</strong> disponíveis neste valor!</span>
        </div>

        <a
          href={offer.checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="offer-cta-button"
          data-testid="offer-cta-button"
        >
          <ShoppingBag size={18} />
          <span>{offer.buttonText}</span>
        </a>
      </div>
    </div>
  );
}
