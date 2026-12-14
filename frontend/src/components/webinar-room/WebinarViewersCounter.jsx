import React, { useState, useEffect, useRef } from 'react';
import { Users } from 'lucide-react';

export function calculateAudienceTarget({
  currentTime = 0,
  totalDuration = 2700,
  initialViewers = 25,
  peakViewers = 450,
  peakMinute = 15,
  offerTriggerSeconds = null,
}) {
  const dur = Math.max(60, Number(totalDuration || 2700));
  const t = Math.max(0, Math.min(dur, Number(currentTime || 0)));
  const initV = Math.max(1, Number(initialViewers || 1));
  const peakV = Math.max(initV, Number(peakViewers || initV));
  const peakSec = Math.max(30, Math.min(dur * 0.85, Number(peakMinute || 15) * 60));

  let target;
  if (t <= peakSec) {
    const p = t / peakSec;
    const curve = 0.55 * (1 - Math.pow(1 - p, 2)) + 0.45 * (p * p * (3 - 2 * p));
    target = initV + (peakV - initV) * curve;
  } else {
    const decayStart = offerTriggerSeconds != null
      ? Math.max(peakSec + 60, Math.min(dur * 0.88, Number(offerTriggerSeconds) + Math.max(300, dur * 0.12)))
      : Math.max(peakSec + 60, dur * 0.78);

    if (t <= decayStart) {
      target = peakV * (0.97 + 0.03 * Math.sin(t / 45));
    } else {
      const d = Math.min(1, (t - decayStart) / Math.max(60, dur - decayStart));
      const finalTarget = Math.max(initV, Math.round(peakV * 0.7));
      target = peakV - (peakV - finalTarget) * d;
    }
  }
  return Math.max(1, Math.round(target));
}

export default function WebinarViewersCounter({
  baseCount = 384,
  audience = null,
  currentTime = 0,
  isActive = true,
}) {
  const hasCurve = Boolean(audience && audience.peak > 0);
  const getTarget = (timeSec) => (
    hasCurve
      ? calculateAudienceTarget({
          currentTime: timeSec,
          totalDuration: audience.totalDuration,
          initialViewers: audience.initial,
          peakViewers: audience.peak,
          peakMinute: audience.peakMinute,
          offerTriggerSeconds: audience.offerTrigger,
        })
      : Math.max(1, Number(baseCount || 25))
  );

  const [viewers, setViewers] = useState(() => getTarget(currentTime));
  const currentTimeRef = useRef(currentTime);
  const audienceRef = useRef(audience);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    audienceRef.current = audience;
    if (audience && audience.peak > 0) {
      setViewers(
        calculateAudienceTarget({
          currentTime: currentTimeRef.current,
          totalDuration: audience.totalDuration,
          initialViewers: audience.initial,
          peakViewers: audience.peak,
          peakMinute: audience.peakMinute,
          offerTriggerSeconds: audience.offerTrigger,
        })
      );
    }
  }, [audience]);

  useEffect(() => {
    if (!isActive) return undefined;

    const interval = setInterval(() => {
      const curAud = audienceRef.current;
      if (curAud && curAud.peak > 0) {
        const target = calculateAudienceTarget({
          currentTime: currentTimeRef.current,
          totalDuration: curAud.totalDuration,
          initialViewers: curAud.initial,
          peakViewers: curAud.peak,
          peakMinute: curAud.peakMinute,
          offerTriggerSeconds: curAud.offerTrigger,
        });
        setViewers((prev) => {
          const maxJitter = Math.max(2, Math.min(8, Math.round(target * 0.025)));
          const jitter = Math.floor(Math.random() * (maxJitter * 2 + 1)) - maxJitter;
          const desired = Math.max(1, target + jitter);
          const diff = desired - prev;
          const maxStep = Math.max(3, Math.round(curAud.peak * 0.04));
          const step = Math.abs(diff) > maxStep ? Math.sign(diff) * maxStep : diff;
          return Math.max(1, prev + step);
        });
      } else {
        setViewers((prev) => {
          const delta = Math.floor(Math.random() * 9) - 4;
          return Math.max(25, prev + delta);
        });
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [isActive]);

  return (
    <div className="webinar-viewers-badge" data-testid="webinar-viewers-counter">
      <span className="live-pulsing-dot" aria-hidden="true" />
      <span className="live-tag">AO VIVO</span>
      <div className="viewers-count">
        <Users size={14} className="viewers-icon" />
        <span>{viewers.toLocaleString('pt-BR')} assistindo</span>
      </div>
    </div>
  );
}
