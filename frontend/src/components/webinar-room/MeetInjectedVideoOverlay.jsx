import React, { useRef, useState } from 'react';
import { Film, Volume2, VolumeX, Square } from 'lucide-react';

export default function MeetInjectedVideoOverlay({ injectedVideo, canModerate = false, onStop }) {
  const videoRef = useRef(null);
  const [muted, setMuted] = useState(false);

  if (!injectedVideo || !/^https?:\/\/.+/i.test(String(injectedVideo.videoUrl || ''))) {
    return null;
  }

  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const elapsedSec = Math.max(0, (Date.now() - Number(injectedVideo.startedAtMs || Date.now())) / 1000);
    if (elapsedSec > 1.5 && Number.isFinite(vid.duration) && elapsedSec < vid.duration) {
      vid.currentTime = elapsedSec;
    }
    vid.play().catch(() => {
      vid.muted = true;
      setMuted(true);
      vid.play().catch(() => {});
    });
  };

  return (
    <div
      data-testid="meet-injected-video-overlay"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: '960px',
        margin: '8px auto 0',
        borderRadius: '14px',
        overflow: 'hidden',
        background: '#020617',
        border: '1px solid rgba(99, 102, 241, 0.5)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 14px', background: 'rgba(79, 70, 229, 0.28)', borderBottom: '1px solid rgba(129, 140, 248, 0.35)' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#e0e7ff', fontSize: '12.5px', fontWeight: 700 }}>
          <Film size={15} />
          <span>{injectedVideo.title || 'Vídeo em Transmissão'}</span>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              if (videoRef.current) videoRef.current.muted = next;
            }}
            data-testid="btn-toggle-injected-video-mute"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(15,23,42,0.7)', color: '#f8fafc', fontSize: '12px', cursor: 'pointer' }}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{muted ? 'Ativar som' : 'Mudo'}</span>
          </button>
          {canModerate && onStop && (
            <button
              type="button"
              onClick={onStop}
              data-testid="btn-stop-injected-video"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 12px', borderRadius: '8px', border: 'none', background: '#dc2626', color: '#ffffff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              <Square size={12} />
              <span>Encerrar Vídeo</span>
            </button>
          )}
        </div>
      </div>

      <video
        ref={videoRef}
        src={injectedVideo.videoUrl}
        autoPlay
        playsInline
        muted={muted}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => { if (canModerate && onStop) onStop(); }}
        data-testid="meet-injected-video-player"
        style={{ width: '100%', maxHeight: '420px', display: 'block', background: '#000000' }}
      />
    </div>
  );
}
