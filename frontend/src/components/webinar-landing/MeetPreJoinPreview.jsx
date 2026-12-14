import React, { useState, useEffect, useRef, useContext } from 'react';
import { Mic, MicOff, Video, VideoOff, Headphones, VolumeX, User } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';
import './meet-prejoin-preview.css';

export default function MeetPreJoinPreview({
  userName = '',
  isRecordedLive = false,
  onDeviceStateChange,
}) {
  const [cameraActive, setCameraActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [headphoneActive, setHeadphoneActive] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Obtém as iniciais do participante para o avatar caso a câmera esteja desativada
  const getInitials = (name) => {
    if (!name || !name.trim()) return 'LF';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  // Liga ou desliga o fluxo real de webcam do usuário
  useEffect(() => {
    let isCancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    if (cameraActive && !isRecordedLive) {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true, audio: false })
          .then((mediaStream) => {
            if (isCancelled) {
              mediaStream.getTracks().forEach((t) => t.stop());
              return;
            }
            streamRef.current = mediaStream;
            if (videoRef.current) {
              videoRef.current.srcObject = mediaStream;
            }
            setCameraError(false);
          })
          .catch(() => {
            if (!isCancelled) {
              setCameraError(true);
              setCameraActive(false);
            }
          });
      }
    } else {
      stopStream();
    }

    return () => {
      isCancelled = true;
      stopStream();
    };
  }, [cameraActive]);

  // Notifica o componente pai sobre mudanças nas preferências de dispositivos
  useEffect(() => {
    if (onDeviceStateChange) {
      onDeviceStateChange({
        camera: cameraActive,
        mic: micActive,
        headphone: headphoneActive,
      });
    }
  }, [cameraActive, micActive, headphoneActive, onDeviceStateChange]);

  const toggleMic = () => {
    if (isRecordedLive) {
      setMicActive(false);
      addToast('Nesta transmissão o microfone fica desligado — você acompanha a aula apenas como espectador.', 'info');
      return;
    }
    setMicActive((prev) => !prev);
  };

  const toggleCamera = () => {
    if (isRecordedLive) {
      setCameraActive(false);
      addToast('Nesta transmissão a câmera fica desligada — fique à vontade para assistir sem aparecer.', 'info');
      return;
    }
    setCameraActive((prev) => !prev);
  };

  const toggleHeadphone = () => setHeadphoneActive((prev) => !prev);

  return (
    <div className="meet-prejoin-wrapper" data-testid="meet-prejoin-component">
      <div className="meet-camera-box" data-testid="meet-camera-box">
        {cameraActive && !cameraError ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="meet-video-element"
            data-testid="meet-video-element"
          />
        ) : (
          <div className="meet-camera-off-state" data-testid="meet-camera-off-state">
            <div className="meet-avatar-circle" data-testid="meet-avatar-circle">
              {userName ? getInitials(userName) : <User size={40} />}
            </div>
            <span className="meet-camera-off-text">
              {cameraError ? 'Câmera indisponível ou bloqueada' : 'A câmera está desligada'}
            </span>
          </div>
        )}

        {/* Barra Flutuante de Controles Google Meet */}
        <div className="meet-controls-bar">
          <button
            type="button"
            className={`meet-circle-btn ${!micActive ? 'off' : ''}`}
            onClick={toggleMic}
            data-testid="btn-toggle-mic"
            aria-disabled={isRecordedLive}
            title={isRecordedLive ? 'Microfone desativado nesta transmissão' : (micActive ? 'Desativar microfone' : 'Ativar microfone')}
            aria-label="Controle de Microfone"
          >
            {micActive ? <Mic size={20} /> : <MicOff size={20} />}
          </button>

          <button
            type="button"
            className={`meet-circle-btn ${!cameraActive ? 'off' : ''}`}
            onClick={toggleCamera}
            data-testid="btn-toggle-camera"
            aria-disabled={isRecordedLive}
            title={isRecordedLive ? 'Câmera desativada nesta transmissão' : (cameraActive ? 'Desativar câmera' : 'Ativar câmera')}
            aria-label="Controle de Câmera"
          >
            {cameraActive ? <Video size={20} /> : <VideoOff size={20} />}
          </button>

          <button
            type="button"
            className={`meet-circle-btn ${!headphoneActive ? 'off' : ''}`}
            onClick={toggleHeadphone}
            data-testid="btn-toggle-headphone"
            title={headphoneActive ? 'Desativar fone / áudio' : 'Ativar fone / áudio'}
            aria-label="Controle de Fone de Ouvido"
          >
            {headphoneActive ? <Headphones size={20} /> : <VolumeX size={20} />}
          </button>
        </div>
      </div>

      {/* Indicador de Status dos Dispositivos */}
      <div className="meet-device-status-info">
        <div className="meet-status-indicator">
          <span className={micActive ? 'status-dot-active' : 'status-dot-muted'} />
          <span>Microfone {micActive ? 'ligado' : 'desligado'}</span>
        </div>
        <div className="meet-status-indicator">
          <span className={cameraActive ? 'status-dot-active' : 'status-dot-muted'} />
          <span>Câmera {cameraActive ? 'ligada' : 'desligada'}</span>
        </div>
        <div className="meet-status-indicator">
          <span className={headphoneActive ? 'status-dot-active' : 'status-dot-muted'} />
          <span>Fone de ouvido {headphoneActive ? 'ativado' : 'mudo'}</span>
        </div>
      </div>
    </div>
  );
}
