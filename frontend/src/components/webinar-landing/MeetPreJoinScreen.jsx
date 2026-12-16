import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Video, VideoOff, MoreVertical, Sparkles, ScanFace } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import MeetDeviceSelectors from './MeetDeviceSelectors';
import MeetPreJoinForm from './MeetPreJoinForm';
import MeetBackgroundBlurVideo from '../webinar-room/MeetBackgroundBlurVideo';
import { resizeAvatarToDataUrl } from './avatarUploadHelper';
import './meet-prejoin-screen.css';

export default function MeetPreJoinScreen({ slug = 'vendas-automaticas', webinarInfo, onJoinLive }) {
  const { addToast } = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [selectedDdi, setSelectedDdi] = useState('55');
  const [cameraActive, setCameraActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [noiseSuppressionOn, setNoiseSuppressionOn] = useState(true);
  const [backgroundBlurOn, setBackgroundBlurOn] = useState(false);
  const [hasGrantedPermission, setHasGrantedPermission] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => {
    try { return localStorage.getItem('liveflow_user_avatar') || ''; } catch { return ''; }
  });

  const handleAvatarFileChange = async (file) => {
    try {
      const dataUrl = await resizeAvatarToDataUrl(file, 200);
      setAvatarUrl(dataUrl);
      try { localStorage.setItem('liveflow_user_avatar', dataUrl); } catch {}
      addToast('📸 Foto/logo atualizada!', 'success');
    } catch {
      addToast('Não foi possível carregar essa imagem.', 'error');
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl('');
    try { localStorage.removeItem('liveflow_user_avatar'); } catch {}
  };

  const videoRef = useRef(null);
  const bgVideoRef = useRef(null);
  const streamRef = useRef(null);

  // Iniciais do participante caso a câmera esteja desativada
  const getInitials = (text) => {
    if (!text || !text.trim()) return '';
    const parts = text.trim().split(' ').filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  // Solicita permissão e ativa câmera e microfone
  const handleRequestPermissions = async () => {
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        streamRef.current = stream;
        setHasGrantedPermission(true);
        setCameraActive(true);
        setMicActive(true);
        setCameraError(false);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } else {
        // Fallback simulado
        setHasGrantedPermission(true);
        setCameraActive(true);
        setMicActive(true);
      }
    } catch {
      setHasGrantedPermission(true);
      setCameraError(true);
      setCameraActive(false);
      setMicActive(false);
    }
  };

  // Liga/desliga câmera
  const toggleCamera = async () => {
    if (!hasGrantedPermission) {
      await handleRequestPermissions();
      return;
    }
    if (cameraActive) {
      if (streamRef.current) {
        streamRef.current.getVideoTracks().forEach((track) => {
          track.enabled = false;
        });
      }
      setCameraActive(false);
    } else {
      if (streamRef.current && streamRef.current.getVideoTracks().length > 0) {
        streamRef.current.getVideoTracks().forEach((track) => {
          track.enabled = true;
        });
        setCameraActive(true);
        setCameraError(false);
      } else {
        try {
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            streamRef.current = stream;
            setCameraActive(true);
            setCameraError(false);
          }
        } catch {
          setCameraError(true);
          setCameraActive(false);
        }
      }
    }
  };

  // Liga/desliga microfone
  const toggleMic = () => {
    if (!hasGrantedPermission) {
      handleRequestPermissions();
      return;
    }
    const nextMic = !micActive;
    setMicActive(nextMic);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = nextMic;
      });
    }
  };

  // Alterna o Supressor Inteligente de Ruído (Botão da Estrelinha)
  const toggleNoiseSuppression = () => {
    const nextState = !noiseSuppressionOn;
    setNoiseSuppressionOn(nextState);

    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => {
        try {
          if (track.applyConstraints) {
            track.applyConstraints({
              noiseSuppression: nextState,
              echoCancellation: nextState,
              autoGainControl: nextState,
            });
          }
        } catch {}
      });
    }

    if (nextState) {
      addToast('✨ Supressor de ruído ativado (filtrando ecos e ruídos de fundo).', 'success');
    } else {
      addToast('Supressor de ruído desativado.', 'info');
    }
  };

  // Alterna o Desfoque de Fundo da Câmera (Background Blur estilo Google Meet)
  const toggleBackgroundBlur = () => {
    const nextBlur = !backgroundBlurOn;
    setBackgroundBlurOn(nextBlur);
    try { localStorage.setItem('liveflow_bg_blur', String(nextBlur)); } catch {}
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((track) => {
        try {
          if (track.applyConstraints) track.applyConstraints({ advanced: [{ backgroundBlur: nextBlur }] });
        } catch {}
      });
    }
    addToast(nextBlur ? '💧 Desfoque de fundo ativado na câmera.' : 'Desfoque de fundo desativado.', nextBlur ? 'success' : 'info');
  };

  // Callback de troca de dispositivo real (Microfone, Alto-falante ou Câmera)
  const handleDeviceChange = async (kind, device) => {
    if (kind === 'audioinput') {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const newAudioStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              deviceId: { exact: device.deviceId },
              echoCancellation: true,
              noiseSuppression: noiseSuppressionOn,
            },
          });
          const newTrack = newAudioStream.getAudioTracks()[0];
          if (newTrack && streamRef.current) {
            streamRef.current.getAudioTracks().forEach((t) => t.stop());
            const oldTrack = streamRef.current.getAudioTracks()[0];
            if (oldTrack) streamRef.current.removeTrack(oldTrack);
            streamRef.current.addTrack(newTrack);
            newTrack.enabled = micActive;
          }
          addToast(`Microfone selecionado: ${device.label || 'Microfone'}`, 'info');
        }
      } catch {}
    } else if (kind === 'videoinput') {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const newVideoStream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: device.deviceId } },
          });
          const newTrack = newVideoStream.getVideoTracks()[0];
          if (newTrack && streamRef.current) {
            streamRef.current.getVideoTracks().forEach((t) => t.stop());
            const oldTrack = streamRef.current.getVideoTracks()[0];
            if (oldTrack) streamRef.current.removeTrack(oldTrack);
            streamRef.current.addTrack(newTrack);
            newTrack.enabled = cameraActive;
            if (videoRef.current) {
              videoRef.current.srcObject = streamRef.current;
              videoRef.current.play().catch(() => {});
            }
          }
          addToast(`Câmera selecionada: ${device.label || 'Câmera'}`, 'info');
        }
      } catch {}
    } else if (kind === 'audiooutput') {
      if (videoRef.current && videoRef.current.setSinkId) {
        try {
          await videoRef.current.setSinkId(device.deviceId);
          addToast(`Alto-falante selecionado: ${device.label || 'Saída de som'}`, 'info');
        } catch {}
      } else {
        addToast(`Alto-falante selecionado: ${device.label || 'Padrão'}`, 'info');
      }
    }
  };

  // Efeito para garantir vinculação da webcam assim que o elemento <video> for montado
  useEffect(() => {
    if (cameraActive && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [cameraActive, hasGrantedPermission]);

  // Limpeza de streams ao desmontar
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 2) {
      addToast('Por favor, informe seu nome com pelo menos 2 caracteres.', 'error');
      return;
    }

    const cleanPhone = phone.trim();
    if (!cleanPhone || cleanPhone.length < 4) {
      addToast('Por favor, informe seu número de WhatsApp com DDD.', 'error');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      addToast('Por favor, informe um e-mail válido.', 'error');
      return;
    }

    const formattedPhone = `+${selectedDdi}${cleanPhone.replace(/\s+/g, '')}`;

    setSubmitting(true);
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const payload = {
        name: cleanName,
        phone: formattedPhone,
        email: cleanEmail,
        utm_source: urlParams.get('utm_source') || undefined,
        utm_medium: urlParams.get('utm_medium') || undefined,
        utm_campaign: urlParams.get('utm_campaign') || undefined,
      };

      const res = await fetch(`/api/v1/webinars/public/${slug}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let leadId = `lead-${Date.now()}`;
      if (res.ok) {
        const attendee = await res.json();
        leadId = attendee.id;
        try {
          const localKey = `hotwebinar_attendees_${slug}`;
          const existing = JSON.parse(localStorage.getItem(localKey) || '[]');
          localStorage.setItem(localKey, JSON.stringify([attendee, ...existing]));
        } catch {}
      }

      try {
        if (avatarUrl) sessionStorage.setItem(`liveflow_avatar_${slug}`, avatarUrl);
        else sessionStorage.removeItem(`liveflow_avatar_${slug}`);
        sessionStorage.setItem(`liveflow_media_prefs_${slug}`, JSON.stringify({ micActive, cameraActive, noiseSuppressionOn, backgroundBlurOn }));
        localStorage.setItem('liveflow_bg_blur', String(backgroundBlurOn));
      } catch {}
      addToast('Inscrição realizada! Entrando na reunião...', 'success');
      const targetMeet = webinarInfo?.meetUrl;
      if (onJoinLive) {
        onJoinLive({ slug, leadId, userName: cleanName, email: cleanEmail, phone: formattedPhone, avatarUrl, meetUrl: targetMeet });
      }
      if (targetMeet) {
        window.location.href = targetMeet;
        return;
      }
    } catch {
      if (onJoinLive) {
        onJoinLive({
          slug,
          userName: cleanName,
          email: cleanEmail,
          phone: formattedPhone,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isButtonEnabled = name.trim().length >= 2 && phone.trim().length >= 4 && email.trim().includes('@');

  return (
    <div className="meet-screen-container" data-testid="meet-prejoin-screen">
      {/* Topbar estilo Google Meet Clean (sem botões externos) */}
      <header className="meet-screen-topbar">
        <div className="meet-brand-box">
          {webinarInfo?.logoUrl ? (
            <img
              src={webinarInfo.logoUrl}
              alt="Logo"
              className="meet-brand-logo-img"
              data-testid="meet-custom-logo"
            />
          ) : (
            <svg viewBox="0 0 48 48" width="36" height="36">
              <path fill="#00832d" d="M37 24v-8.5c0-1.93-1.57-3.5-3.5-3.5H7.5C5.57 12 4 13.57 4 15.5v17c0 1.93 1.57 3.5 3.5 3.5h26c1.93 0 3.5-1.57 3.5-3.5V24z"/>
              <path fill="#0066da" d="M37 24l7-5.5v19L37 32V24z"/>
              <path fill="#e53935" d="M37 15.5c0-.97-.4-1.85-1.03-2.47L4 36h29.5c1.93 0 3.5-1.57 3.5-3.5v-17z"/>
              <path fill="#ffb300" d="M33.5 12H7.5C5.57 12 4 13.57 4 15.5v2.85l32 17.65V15.5c0-1.93-1.57-3.5-3.5-3.5z"/>
            </svg>
          )}
          <span className="meet-brand-text">Meet</span>
        </div>
      </header>

      {/* Main Grid Centralizado */}
      <main className="meet-screen-main">
        <div className="meet-screen-grid">
          {/* Coluna da Esquerda: Card de Vídeo & Dispositivos */}
          <div className="meet-video-column">
            <div className="meet-video-card" data-testid="meet-video-card">
              <button
                type="button"
                className="meet-card-options-btn"
                title="Mais opções"
                aria-label="Mais opções"
              >
                <MoreVertical size={20} />
              </button>

              {backgroundBlurOn && (
                <div className="meet-bg-blur-pill" data-testid="badge-bg-blur-active">
                  <ScanFace size={14} />
                  <span>Fundo desfocado</span>
                </div>
              )}

              {!hasGrantedPermission && !cameraActive ? (
                <div className="meet-permission-prompt" data-testid="meet-permission-prompt">
                  <h2 className="meet-permission-title">Ativar câmera e microfone para a reunião?</h2>
                  <button
                    type="button"
                    className="meet-permission-btn"
                    onClick={handleRequestPermissions}
                    data-testid="btn-allow-permissions"
                  >
                    Permitir o acesso ao microfone e à câmera
                  </button>
                </div>
              ) : cameraActive && !cameraError ? (
                <MeetBackgroundBlurVideo
                  stream={streamRef.current}
                  blurEnabled={backgroundBlurOn}
                  muted={true}
                  className="meet-webcam-feed"
                  testId="meet-webcam-feed"
                  videoRefCallback={(el) => {
                    videoRef.current = el;
                  }}
                />
              ) : (
                <div className="meet-avatar-placeholder" data-testid="meet-avatar-circle" style={avatarUrl ? { padding: 0, overflow: 'hidden' } : undefined}>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={name || 'Avatar'} data-testid="meet-preview-avatar-img" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    name ? getInitials(name) : 'EU'
                  )}
                </div>
              )}

              {/* Controles Redondos Flutuantes Inferiores */}
              <div className="meet-floating-controls">
                <button
                  type="button"
                  className={`meet-ctrl-btn ${micActive ? 'active' : 'muted'}`}
                  onClick={toggleMic}
                  data-testid="btn-meet-mic"
                  title={micActive ? 'Desativar microfone' : 'Ativar microfone'}
                  aria-label="Microfone"
                >
                  {micActive ? <Mic size={20} /> : <MicOff size={20} />}
                </button>

                <button
                  type="button"
                  className={`meet-ctrl-btn ${cameraActive ? 'active' : 'muted'}`}
                  onClick={toggleCamera}
                  data-testid="btn-meet-camera"
                  title={cameraActive ? 'Desativar câmera' : 'Ativar câmera'}
                  aria-label="Câmera"
                >
                  {cameraActive ? <Video size={20} /> : <VideoOff size={20} />}
                </button>

                <button
                  type="button"
                  className={`meet-ctrl-btn ${noiseSuppressionOn ? 'noise-active' : 'subtle'}`}
                  onClick={toggleNoiseSuppression}
                  data-testid="btn-meet-noise-suppression"
                  title={noiseSuppressionOn ? 'Supressor de ruído ativado (filtrando ecos e barulhos de fundo)' : 'Ativar supressor inteligente de ruído'}
                  aria-label="Supressor de Ruído"
                >
                  <Sparkles size={20} />
                </button>

                <button
                  type="button"
                  className={`meet-ctrl-btn ${backgroundBlurOn ? 'noise-active' : 'subtle'}`}
                  onClick={toggleBackgroundBlur}
                  data-testid="btn-meet-bg-blur"
                  title={backgroundBlurOn ? 'Desfoque de fundo ativado (clique para desativar)' : 'Desfocar o fundo da câmera'}
                  aria-label="Desfocar Fundo"
                >
                  <ScanFace size={20} />
                </button>
              </div>
            </div>

            {/* Seletores Funcionais de Dispositivos (Microfone, Alto-falantes e Câmera) */}
            <MeetDeviceSelectors
              hasPermission={hasGrantedPermission}
              stream={streamRef.current}
              onDeviceChange={handleDeviceChange}
            />
          </div>

          {/* Coluna da Direita: Formulário Modularizado de Inscrição */}
          <MeetPreJoinForm
            name={name}
            setName={setName}
            phone={phone}
            setPhone={setPhone}
            email={email}
            setEmail={setEmail}
            selectedDdi={selectedDdi}
            setSelectedDdi={setSelectedDdi}
            avatarUrl={avatarUrl}
            onAvatarFileChange={handleAvatarFileChange}
            onRemoveAvatar={handleRemoveAvatar}
            submitting={submitting}
            onSubmit={handleSubmit}
          />
        </div>
      </main>

      {/* Footer Minimalista */}
      <footer className="meet-screen-footer">
        <p>
          Ao participar, você concorda com os Termos de Serviço e a Política de Privacidade.
        </p>
      </footer>
    </div>
  );
}
