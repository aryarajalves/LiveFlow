import React, { useState, useEffect } from 'react';
import { Clock, Eye, EyeOff } from 'lucide-react';

export const formatMeetingDuration = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function MeetDurationBadge({ startedAt }) {
  const [showTimer, setShowTimer] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0
  );

  useEffect(() => {
    const base = startedAt || Date.now();
    const update = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  return (
    <button
      type="button"
      className="meeting-multi-pill"
      onClick={() => setShowTimer((prev) => !prev)}
      data-testid="meeting-duration-toggle"
      title={showTimer ? 'Clique para ocultar o tempo da reunião' : 'Clique para ver o tempo da reunião'}
      style={{
        cursor: 'pointer',
        border: '1px solid rgba(148, 163, 184, 0.28)',
        background: showTimer ? 'rgba(30, 41, 59, 0.85)' : 'rgba(30, 41, 59, 0.45)',
        color: showTimer ? '#e2e8f0' : '#94a3b8',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <Clock size={12} />
      {showTimer ? (
        <span data-testid="meeting-duration-value">{formatMeetingDuration(elapsedSeconds)}</span>
      ) : (
        <span>Tempo</span>
      )}
      {showTimer ? <EyeOff size={11} style={{ opacity: 0.65 }} /> : <Eye size={11} style={{ opacity: 0.65 }} />}
    </button>
  );
}
