import React, { useState, useEffect, useRef } from 'react';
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

export function calculateDynamicSpots({
  currentTime = 0,
  triggerTime = 0,
  durationSeconds = 900,
  initialSpots = 14,
  minSpots = 2,
  spotsSchedule = [],
}) {
  const initS = Math.max(1, Number(initialSpots || 14));
  const minS = Math.max(0, Math.min(initS, Number(minSpots !== undefined && minSpots !== null ? minSpots : 2)));
  const t = Math.max(0, Number(currentTime || 0));
  const trig = Math.max(0, Number(triggerTime || 0));

  if (Array.isArray(spotsSchedule) && spotsSchedule.length > 0) {
    const valid = spotsSchedule
      .filter((m) => m && Number.isFinite(Number(m.offset_seconds)) && Number.isFinite(Number(m.spots)))
      .sort((a, b) => Number(a.offset_seconds) - Number(b.offset_seconds));
    if (valid.length > 0) {
      let current = initS;
      for (const mark of valid) {
        if (t >= Number(mark.offset_seconds)) {
          current = Math.max(minS, Math.min(initS, Number(mark.spots)));
        }
      }
      return current;
    }
  }

  if (t <= trig) return initS;
  const dur = Math.max(30, Number(durationSeconds || 900));
  const progress = Math.min(1, (t - trig) / dur);
  // Curva orgânica: cai um pouco mais rápido no início e aperta no final do pitch
  const eased = 0.65 * Math.pow(progress, 0.8) + 0.35 * progress;
  return Math.max(minS, Math.round(initS - (initS - minS) * eased));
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
    minSpots: 2,
    spotsSchedule: [],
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
  const [spotNotice, setSpotNotice] = useState('');

  const spotsRemaining = calculateDynamicSpots({
    currentTime,
    triggerTime,
    durationSeconds: totalDuration,
    initialSpots: safeOffer.initialSpots || 14,
    minSpots: safeOffer.minSpots !== undefined ? safeOffer.minSpots : 2,
    spotsSchedule: safeOffer.spotsSchedule,
  });
  const prevSpotsRef = useRef(spotsRemaining);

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
    if (!isTriggered) {
      prevSpotsRef.current = spotsRemaining;
      return undefined;
    }
    if (spotsRemaining < prevSpotsRef.current) {
      const diff = prevSpotsRef.current - spotsRemaining;
      prevSpotsRef.current = spotsRemaining;
      setSpotNotice(diff === 1 ? '🔥 1 vaga preenchida agora' : `🔥 ${diff} vagas preenchidas agora`);
      const timer = setTimeout(() => setSpotNotice(''), 4000);
      return () => clearTimeout(timer);
    }
    prevSpotsRef.current = spotsRemaining;
    return undefined;
  }, [spotsRemaining, isTriggered]);

  if (!isTriggered) {
    return null;
  }

  const isExpired = secondsRemaining <= 0;
  const isUrgent = !isExpired && secondsRemaining <= 120;
  const isLowSpots = spotsRemaining > 0 && spotsRemaining <= 3;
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

        <div
          className="offer-spots-alert"
          data-testid="offer-spots-alert"
          data-low-spots={isLowSpots ? 'true' : 'false'}
          style={
            spotsRemaining === 0 || isLowSpots
              ? { background: 'rgba(239, 68, 68, 0.16)', borderColor: 'rgba(248, 113, 113, 0.5)', color: '#fecaca' }
              : undefined
          }
        >
          <Sparkles size={14} className="spots-sparkle-icon" />
          {spotsRemaining === 0 ? (
            <span data-testid="offer-spots-sold-out"><strong>Vagas esgotadas</strong> para esta condição!</span>
          ) : isLowSpots ? (
            <span>{spotsRemaining === 1 ? <><strong>Última 1 vaga</strong> disponível!</> : <><strong>Últimas {spotsRemaining} vagas</strong> disponíveis neste valor!</>}</span>
          ) : (
            <span>Restam apenas <strong>{spotsRemaining} vagas</strong> disponíveis neste valor!</span>
          )}
        </div>

        {spotNotice && (
          <div
            data-testid="offer-spot-filled-notice"
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#fde68a',
              background: 'rgba(245, 158, 11, 0.16)',
              border: '1px solid rgba(251, 191, 36, 0.35)',
              borderRadius: '8px',
              padding: '5px 10px',
              textAlign: 'center',
              marginBottom: '8px',
            }}
          >
            {spotNotice}
          </div>
        )}

        {(isExpired && safeOffer.hideWhenExpired) || spotsRemaining === 0 ? (
          <div
            data-testid="offer-cta-expired"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px 16px', borderRadius: '10px', background: '#334155', color: '#cbd5e1', fontSize: '13.5px', fontWeight: 700 }}
          >
            <Lock size={16} />
            <span>{spotsRemaining === 0 ? 'Vagas esgotadas para esta oferta' : 'Tempo esgotado para esta condição especial'}</span>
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
