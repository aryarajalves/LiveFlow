import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle, PlayCircle } from 'lucide-react';
import WebinarOfferCard from './WebinarOfferCard';
import WebinarEngagementOverlay from './WebinarEngagementOverlay';

function formatCountdown(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec || 0)));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const hhmmss = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return d > 0 ? `${d}d ${hhmmss}` : hhmmss;
}

export default function WebinarReplayRoom({ slug }) {
  const [replayData, setReplayData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    let active = true;
    const loadReplay = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetch(`/api/v1/webinars/public/${slug}/replay`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Sala de replay indisponível.');
        if (!active) return;
        setReplayData(data);
        setRemainingSeconds(data.remaining_seconds);
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Não foi possível carregar o replay.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadReplay();
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    if (remainingSeconds === null || remainingSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [remainingSeconds !== null]);

  if (loading) {
    return (
      <div data-testid="replay-loading" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', color: '#e2e8f0' }}>
        Carregando sala de replay...
      </div>
    );
  }

  const isExpired = Boolean(replayData?.is_expired || (remainingSeconds !== null && remainingSeconds <= 0));
  if (errorMsg || !replayData || isExpired) {
    return (
      <div data-testid="replay-expired-screen" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', padding: '24px' }}>
        <div style={{ maxWidth: '460px', width: '100%', background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', padding: '28px', textAlign: 'center', color: '#f8fafc' }}>
          <AlertTriangle size={36} style={{ color: '#f59e0b', marginBottom: '12px' }} />
          <h2 style={{ margin: '0 0 8px', fontSize: '20px' }}>{isExpired ? 'Replay Expirado' : 'Replay Indisponível'}</h2>
          <p style={{ margin: 0, fontSize: '14px', color: '#94a3b8' }}>
            {errorMsg || 'O prazo para assistir à gravação desta transmissão já foi encerrado.'}
          </p>
        </div>
      </div>
    );
  }

  const offer = replayData.offer
    ? {
        triggerTime: replayData.offer.trigger_seconds,
        title: replayData.offer.title,
        description: replayData.offer.description,
        originalPrice: replayData.offer.original_price,
        promoPrice: replayData.offer.promo_price,
        buttonText: replayData.offer.button_text,
        checkoutUrl: replayData.offer.checkout_url,
        durationSeconds: replayData.offer.countdown_seconds,
        countdownLabel: replayData.offer.countdown_label,
        hideWhenExpired: Boolean(replayData.offer.hide_when_expired),
        initialSpots: replayData.offer.initial_spots,
        minSpots: replayData.offer.min_spots ?? 2,
        spotsSchedule: replayData.offer.spots_schedule || [],
        supportWhatsappNumber: replayData.offer.support_whatsapp_number || '',
        supportWhatsappMessage: replayData.offer.support_whatsapp_message || '',
      }
    : null;

  return (
    <div data-testid="webinar-replay-room" style={{ minHeight: '100vh', background: '#0b1120', color: '#f8fafc', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', padding: '14px 24px', borderBottom: '1px solid #1e293b', background: '#0f172a' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {replayData.logo_url && (
            <img src={replayData.logo_url} alt="Logo" style={{ height: '30px', objectFit: 'contain', borderRadius: '4px' }} />
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 10px', borderRadius: '999px', background: '#4f46e5', color: '#ffffff', fontSize: '11.5px', fontWeight: 700 }}>
            <PlayCircle size={13} /> REPLAY
          </span>
          <h1 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>{replayData.title}</h1>
        </div>

        {remainingSeconds !== null && (
          <div data-testid="replay-countdown-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.4)', color: '#fcd34d', fontSize: '12.5px', fontWeight: 700 }}>
            <Clock size={14} />
            <span>Expira em {formatCountdown(remainingSeconds)}</span>
          </div>
        )}
      </header>

      <main style={{ maxWidth: '1020px', width: '100%', margin: '24px auto', padding: '0 20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ position: 'relative', borderRadius: '14px', overflow: 'hidden', background: '#000000', border: '1px solid #1e293b' }}>
          <video
            src={replayData.video_url}
            controls
            playsInline
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
            style={{ width: '100%', maxHeight: '72vh', display: 'block' }}
            data-testid="replay-video-player"
          />
          <WebinarEngagementOverlay slug={slug} engagementConfig={replayData.engagement_config} currentTime={currentTime} />
        </div>

        {offer && currentTime >= Number(offer.triggerTime || 0) && (
          <WebinarOfferCard offer={offer} currentTime={currentTime} />
        )}
      </main>
    </div>
  );
}
