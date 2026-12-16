import React, { useRef, useState, useEffect } from 'react';
import { Volume2, VolumeX, Maximize2, Play, AlertTriangle } from 'lucide-react';

const DEFAULT_DEMO_VIDEO = 'https://cdn.plyr.io/static/demo/View_From_A_Blue_Moon_Trailer-576p.mp4';

export default function WebinarPlayer({
  videoUrl = DEFAULT_DEMO_VIDEO,
  title = 'Transmissão Ao Vivo',
  initialTime = 0,
  onTimeUpdate,
  onEnded,
}) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const [isMuted, setIsMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [videoError, setVideoError] = useState(null);
  const hideControlsTimerRef = useRef(null);

  const revealControls = () => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current) {
      window.clearTimeout(hideControlsTimerRef.current);
    }
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  };

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(active);
      if (!active) {
        try {
          window.screen?.orientation?.unlock?.();
        } catch {}
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    };
  }, []);

  const activeVideoUrl = videoUrl || DEFAULT_DEMO_VIDEO;

  // Carrega e tenta autoplay silencioso conforme políticas do navegador
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setVideoError(null);
    video.muted = true;

    const tryAutoplay = async () => {
      try {
        await video.play();
        setIsPlaying(true);
      } catch (err) {
        // Autoplay aguarda interação do usuário
        setIsPlaying(false);
      }
    };

    tryAutoplay();
  }, [activeVideoUrl]);

  // Metadados carregados: ajusta o relógio da live (initialTime) com segurança
  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;

    setVideoError(null);

    if (initialTime > 0) {
      if (video.duration && initialTime >= video.duration) {
        video.currentTime = initialTime % video.duration;
      } else {
        video.currentTime = initialTime;
      }
    }

    video.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const handleVideoError = () => {
    setVideoError(
      'Não foi possível reproduzir este vídeo. O link pode estar inacessível, bloqueado por permissões de servidor (403) ou em formato não suportado.'
    );
    setIsPlaying(false);
  };

  // Bloqueio rigoroso de atalhos de teclado (Espaço, Setas, J, K, L)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const blockedKeys = ['Space', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyK', 'KeyJ', 'KeyL'];
      if (blockedKeys.includes(e.code) || blockedKeys.includes(e.key)) {
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
          e.preventDefault();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Desbloqueia o som e garante a continuidade do "ao vivo"
  const handleUnlockAudio = () => {
    const video = videoRef.current;
    if (!video) return;

    const targetVolume = volume > 0 ? volume : 1;
    video.volume = targetVolume;
    video.muted = false;
    setVolume(targetVolume);
    setIsMuted(false);
    setAudioUnlocked(true);
    video.play().then(() => setIsPlaying(true)).catch(() => {});
  };

  const toggleMute = (e) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;

    const nextMuted = !isMuted;
    if (!nextMuted && volume === 0) {
      video.volume = 1;
      setVolume(1);
    }
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) setAudioUnlocked(true);
  };

  const handleVolumeChange = (e) => {
    e.stopPropagation();
    const nextVolume = parseFloat(e.target.value);
    const video = videoRef.current;
    setVolume(nextVolume);
    if (video) {
      video.volume = nextVolume;
      const shouldMute = nextVolume === 0;
      video.muted = shouldMute;
      setIsMuted(shouldMute);
      if (!shouldMute) {
        setAudioUnlocked(true);
      }
    }
  };

  const toggleFullscreen = (e) => {
    e.stopPropagation();
    revealControls();
    if (!containerRef.current) return;

    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fsEl) {
      const reqFs = containerRef.current.requestFullscreen || containerRef.current.webkitRequestFullscreen;
      if (typeof reqFs === 'function') {
        Promise.resolve(reqFs.call(containerRef.current))
          .then(() => {
            setIsFullscreen(true);
            try {
              const lockPromise = window.screen?.orientation?.lock?.('landscape');
              if (lockPromise && typeof lockPromise.catch === 'function') lockPromise.catch(() => {});
            } catch {}
          })
          .catch(() => {});
      } else if (videoRef.current && typeof videoRef.current.webkitEnterFullscreen === 'function') {
        try {
          videoRef.current.webkitEnterFullscreen();
        } catch {}
      }
    } else {
      const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFs === 'function') {
        Promise.resolve(exitFs.call(document))
          .then(() => {
            setIsFullscreen(false);
            try {
              window.screen?.orientation?.unlock?.();
            } catch {}
          })
          .catch(() => {});
      }
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current && onTimeUpdate) {
      onTimeUpdate(videoRef.current.currentTime);
    }
  };

  const handleStartPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    video.play().then(() => setIsPlaying(true)).catch(() => {});
  };

  return (
    <div
      ref={containerRef}
      className={`webinar-player-wrapper ${isFullscreen ? 'is-fullscreen' : ''}`}
      data-testid="webinar-player-container"
      onContextMenu={(e) => e.preventDefault()}
      onClick={revealControls}
      onTouchStart={revealControls}
      onMouseMove={revealControls}
    >
      <video
        ref={videoRef}
        src={activeVideoUrl}
        className="webinar-video-element"
        playsInline
        muted={isMuted}
        onLoadedMetadata={handleLoadedMetadata}
        onError={handleVideoError}
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => {
          setIsPlaying(false);
          if (onEnded) onEnded();
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          if (videoRef.current && isPlaying && !videoError && !videoRef.current.ended) {
            videoRef.current.play().catch(() => {});
          }
        }}
        controls={false}
        data-testid="webinar-video"
      />

      {/* Overlay de Erro caso a URL seja inválida ou bloqueada */}
      {videoError && (
        <div className="video-error-overlay" data-testid="video-error-overlay">
          <div className="video-error-card">
            <AlertTriangle size={36} color="#f87171" />
            <h3>Transmissão Indisponível</h3>
            <p>{videoError}</p>
            <span className="video-error-url" title={activeVideoUrl}>
              URL: {activeVideoUrl}
            </span>
            <button
              type="button"
              className="btn-retry-video"
              onClick={() => {
                setVideoError(null);
                if (videoRef.current) {
                  videoRef.current.load();
                }
              }}
              data-testid="btn-retry-video"
            >
              Tentar Novamente
            </button>
          </div>
        </div>
      )}

      {/* Overlay de Desbloqueio de Áudio (Autoplay Bypass) */}
      {!audioUnlocked && !videoError && (
        <div
          className="audio-unlock-overlay"
          onClick={handleUnlockAudio}
          role="button"
          tabIndex={0}
          data-testid="audio-unlock-overlay"
        >
          <div className="audio-unlock-card">
            <div className="audio-unlock-icon-pulse">
              <VolumeX size={32} />
            </div>
            <h3>Sua transmissão já começou!</h3>
            <p>Clique em qualquer lugar da tela para ativar o som</p>
            <button type="button" className="audio-unlock-btn" data-testid="unlock-audio-button">
              <Volume2 size={18} />
              <span>Entrar com Áudio Ativo</span>
            </button>
          </div>
        </div>
      )}

      {/* Overlay de Iniciar Transmissão caso o autoplay tenha sido pausado */}
      {!isPlaying && !videoError && audioUnlocked && (
        <div
          className="play-fallback-overlay"
          onClick={handleStartPlay}
          data-testid="play-fallback-overlay"
        >
          <button type="button" className="big-play-btn" data-testid="big-play-button">
            <Play size={28} />
            <span>Continuar Transmissão</span>
          </button>
        </div>
      )}

      {/* Barra de Controles Segura */}
      <div className={`safe-player-controls ${controlsVisible ? 'is-visible' : ''}`} data-testid="safe-player-controls">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="player-control-btn"
            onClick={toggleMute}
            title={isMuted ? 'Ativar som' : 'Desativar som'}
            data-testid="toggle-mute-button"
          >
            {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={isMuted ? 0 : volume}
            onChange={handleVolumeChange}
            onClick={(e) => e.stopPropagation()}
            aria-label="Volume do vídeo"
            title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
            data-testid="volume-slider"
            style={{
              width: '84px',
              accentColor: '#6366f1',
              cursor: 'pointer',
            }}
          />
        </div>

        <div className="live-stream-label">
          <span className="live-indicator-bullet" />
          <span>TRANSMISSÃO AO VIVO</span>
        </div>

        <button
          type="button"
          className="player-control-btn"
          onClick={toggleFullscreen}
          title="Tela cheia"
          data-testid="toggle-fullscreen-button"
        >
          <Maximize2 size={20} />
        </button>
      </div>
    </div>
  );
}
