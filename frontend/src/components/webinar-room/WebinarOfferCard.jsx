import React, { useState, useEffect } from 'react';
import { ShoppingBag, Clock, Sparkles, Flame, Lock } from 'lucide-react';

function formatCountdown(totalSecs) {
  const s = Math.max(0, Math.floor(Number(totalSecs || 0)));
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function WebinarOfferCard({
  offer = {
    triggerTime: 10,
    title: 'Acesso VIP: Método LiveFlow Pro',
    description: 'Condição exclusiva liberada apenas para quem está ao vivo nesta sessão.',
    originalPrice: 'R$ 997,00',
    promoPrice: '12x de R$ 49,90 ou R$ 497 à vista',
    buttonText: 'QUERO APROVEITAR A OFERTA AGORA',
    checkoutUrl: 'https://pay.hotmart.com/demo',
    durationSeconds: 900,
    countdownLabel: 'Bônus especial expira em',
    hideWhenExpired: false,
    initialSpots: 14,
  },
  currentTime = 0,
  onOfferClick,
}) {
  const safeOffer = offer || {};
  const totalDuration = Math.max(10, Number(safeOffer.durationSeconds || 900));
  const triggerTime = Number(safeOffer.triggerTime || 0);
  const isTriggered = Boolean(offer) && currentTime >= triggerTime;

  const computeInitialRemaining = () => {
    const elapsedSinceTrigger = Math.max(0, Math.floor(currentTime - triggerTime));
    return Math.max(0, totalDuration - elapsedSinceTrigger);
  };

  const [secondsRemaining, setSecondsRemaining] = useState(computeInitialRemaining);
  const [spotsRemaining, setSpotsRemaining] = useState(safeOffer.initialSpots || 14);

  useEffect(() => {
    if (!isTriggered) return;
    setSecondsRemaining(computeInitialRemaining());
  }, [isTriggered, totalDuration, triggerTime]);

  useEffect(() => {
    if (!isTriggered) return undefined;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isTriggered]);

  useEffect(() => {
    if (!isTriggered) return undefined;
    const spotsTimer = setInterval(() => {
      setSpotsRemaining((prev) => (prev > 3 ? prev - 1 : 3));
    }, 18000);
    return () => clearInterval(spotsTimer);
  }, [isTriggered]);

  if (!isTriggered) {
    return null;
  }

  const isExpired = secondsRemaining <= 0;
  const isUrgent = !isExpired && secondsRemaining <= 120;
  const progressPct = Math.max(0, Math.min(100, Math.round((secondsRemaining / totalDuration) * 100)));
  const countdownText = (safeOffer.countdownLabel || 'Bônus especial expira em').trim();

  return (
    <div className="webinar-offer-card-container animate-fade-in" data-testid="webinar-offer-card">
      <div className="offer-header-banner">
        <div className="offer-badge-urgent">
          <Flame size={14} className="offer-flame-icon" />
          <span>OFERTA ESPECIAL DA LIVE</span>
        </div>
        {isExpired ? (
          <div className="offer-countdown-box" data-testid="offer-expired-badge" style={{ background: 'rgba(239, 68, 68, 0.2)', borderColor: 'rgba(239, 68, 68, 0.5)', color: '#fca5a5' }}>
            <Clock size={13} />
            <span>Condição especial encerrada</span>
          </div>
        ) : (
          <div
            className="offer-countdown-box"
            data-testid="offer-countdown-value"
            data-urgent={isUrgent ? 'true' : 'false'}
            title="Tempo restante desta condição"
            style={isUrgent ? { background: 'rgba(239, 68, 68, 0.24)', borderColor: 'rgba(248, 113, 113, 0.65)', color: '#fecaca' } : undefined}
          >
            <Clock size={13} />
            <span>{countdownText}: <strong>{formatCountdown(secondsRemaining)}</strong></span>
          </div>
        )}
      </div>

      {/* Barra de progresso regressiva */}
      <div style={{ width: '100%', height: '4px', background: 'rgba(15, 23, 42, 0.4)' }}>
        <div
          data-testid="offer-countdown-progress"
          style={{
            width: `${progressPct}%`,
            height: '100%',
            background: isUrgent || isExpired ? '#ef4444' : '#22c55e',
            transition: 'width 0.5s linear',
          }}
        />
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

        {isExpired && safeOffer.hideWhenExpired ? (
          <div
            data-testid="offer-cta-expired"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px 16px', borderRadius: '10px', background: '#334155', color: '#cbd5e1', fontSize: '13.5px', fontWeight: 700 }}
          >
            <Lock size={16} />
            <span>Tempo esgotado para esta condição especial</span>
          </div>
        ) : (
          <a
            href={offer.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="offer-cta-button"
            data-testid="offer-cta-button"
            onClick={() => { if (onOfferClick) onOfferClick(); }}
          >
            <ShoppingBag size={18} />
            <span>{offer.buttonText}</span>
          </a>
        )}
      </div>
    </div>
  );
}
