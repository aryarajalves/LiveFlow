import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  Users,
  UserPlus,
  Maximize2,
  Minimize2,
  Download,
  MessageSquare,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import useLiveMeetingWebRTC from './useLiveMeetingWebRTC';
import MeetParticipantTile from './MeetParticipantTile';
import MeetParticipantsModal from './MeetParticipantsModal';
import MeetControlsDock from './MeetControlsDock';
import './live-meeting-room.css';

export default function LiveMeetingRoom({
  slug = 'sala-demonstracao',
  title = 'Reunião ao Vivo',
  userName = 'Participante',
  isSuperAdmin = false,
  logoUrl,
  onLeave,
  onChatMessagesChange,
  registerChatSender,
  isChatOpen = true,
  onToggleChat,
}) {
  const { addToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [noiseSuppressionOn, setNoiseSuppressionOn] = useState(true);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [isParticipantsModalOpen, setIsParticipantsModalOpen] = useState(false);

  // Hook WebRTC nativo com sinalização WebSocket para múltiplos participantes e moderação
  const {
    peerId,
    remotePeers,
    chatMessages,
    isLocalHandRaised,
    isLocalAdmin,
    sendChatMessage,
    sendMediaState,
    toggleLocalHandRaised,
    promotePeerToAdmin,
    muteRemotePeer,
    requestUnmuteRemotePeer,
    lowerPeerHand,
  } = useLiveMeetingWebRTC({
    slug,
    userName,
    localStream,
    initialIsAdmin: Boolean(isSuperAdmin),
    onModeratorMute: (moderatorName) => {
      setMicOn(false);
      addToast(`O administrador ${moderatorName} silenciou o seu microfone.`, 'error');
    },
    onModeratorUnmuteRequest: (moderatorName) => {
      addToast(`O administrador ${moderatorName} solicitou que você ative o microfone.`, 'info');
    },
    onHandRaisedToast: (raisedUserName) => {
      addToast(`✋ ${raisedUserName} levantou a mão para falar!`, 'info');
    },
  });

  useEffect(() => {
    if (onChatMessagesChange) onChatMessagesChange(chatMessages);
  }, [chatMessages, onChatMessagesChange]);

  useEffect(() => {
    if (registerChatSender) registerChatSender(sendChatMessage);
  }, [registerChatSender, sendChatMessage]);

  const containerRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const screenVideoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  const formatTimer = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const attachStream = (el, stream) => {
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
      el.play().catch(() => {});
    }
  };

  // Inicializa webcam e microfone com cancelamento de eco e supressão de ruídos
  useEffect(() => {
    let isCancelled = false;
    const audioOptions = {
      echoCancellation: true,
      noiseSuppression: noiseSuppressionOn,
      autoGainControl: true,
      googEchoCancellation: true,
      googNoiseSuppression: true,
      googHighpassFilter: true,
      googTypingNoiseDetection: true,
    };

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: audioOptions })
        .then((stream) => {
          if (isCancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          cameraStreamRef.current = stream;
          setLocalStream(stream);
          stream.getVideoTracks().forEach((t) => { t.enabled = cameraOn; });
          stream.getAudioTracks().forEach((t) => { t.enabled = micOn; });
        })
        .catch(() => {
          if (!isCancelled) setCameraOn(false);
        });
    }

    return () => {
      isCancelled = true;
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        cameraStreamRef.current = null;
      }
      setLocalStream(null);
    };
  }, []);

  // Alterna ativação da trilha de vídeo
  useEffect(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = cameraOn;
      });
    }
    if (sendMediaState) {
      sendMediaState(cameraOn, micOn);
    }
  }, [cameraOn, sendMediaState]);

  // Alterna ativação da trilha de áudio
  useEffect(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = micOn;
      });
    }
    if (sendMediaState) {
      sendMediaState(cameraOn, micOn);
    }
  }, [micOn, sendMediaState]);

  // Alterna supressor de ruído
  const handleToggleNoiseSuppression = () => {
    const nextState = !noiseSuppressionOn;
    setNoiseSuppressionOn(nextState);
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getAudioTracks().forEach((track) => {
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
      addToast('Supressor de ruído ativado (ruídos e ecos filtrados).', 'success');
    } else {
      addToast('Supressor de ruído desativado.', 'info');
    }
  };

  // Encerramento seguro da chamada pelo botão Sair
  const handleHangup = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalStream(null);
    if (onLeave) {
      onLeave();
    }
  };

  // Alternar levantar a mão
  const handleToggleHandRaise = () => {
    const next = toggleLocalHandRaised();
    if (next) {
      addToast('✋ Você levantou a mão para falar.', 'info');
    } else {
      addToast('Você abaixou a mão.', 'info');
    }
  };

  // Compartilhamento de tela
  const handleToggleScreenShare = async () => {
    if (isSharingScreen) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setIsSharingScreen(false);
      return;
    }

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        screenStreamRef.current = displayStream;
        setIsSharingScreen(true);
        const videoTrack = displayStream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            setIsSharingScreen(false);
            screenStreamRef.current = null;
          };
        }
      } else {
        setIsSharingScreen(true);
      }
    } catch {}
  };

  // Gravação
  const handleToggleRecording = () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        setRecordedVideoUrl(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '#gravacao-salva');
      }
      setIsRecording(false);
      return;
    }

    setRecordedVideoUrl(null);
    setRecordingSeconds(0);
    recordedChunksRef.current = [];

    const activeStream = screenStreamRef.current || cameraStreamRef.current;
    if (activeStream && typeof MediaRecorder !== 'undefined') {
      try {
        const recorder = new MediaRecorder(activeStream);
        recorder.ondataavailable = (e) => { if (e.data?.size > 0) recordedChunksRef.current.push(e.data); };
        recorder.onstop = () => {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          setRecordedVideoUrl(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '#gravacao-salva');
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch {}
    }
    setIsRecording(true);
  };

  const handleCopyLink = () => {
    if (navigator.clipboard) navigator.clipboard.writeText(`${window.location.origin}/live?slug=${slug}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } else if (containerRef.current && containerRef.current.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const canModerate = Boolean(isSuperAdmin || isLocalAdmin);
  const totalParticipants = 1 + remotePeers.length;
  const hasRaisedHandsAnywhere = Boolean(isLocalHandRaised || remotePeers.some((p) => p.handRaised));

  return (
    <div ref={containerRef} className={`live-meeting-container ${isFullscreen ? 'is-fullscreen' : ''}`} data-testid="live-meeting-room">
      {/* Topbar Clean */}
      <div className="live-meeting-topbar">
        <div className="meeting-indicator">
          {logoUrl && (
            <img
              src={logoUrl}
              alt="Logo"
              className="meeting-brand-logo"
              data-testid="room-brand-logo"
              style={{ maxHeight: '24px', maxWidth: '90px', objectFit: 'contain', marginRight: '6px', borderRadius: '4px' }}
            />
          )}
          <span className="meeting-live-badge">
            <span className="pulse-dot" />
            Na Chamada
          </span>
          <span className="meeting-room-name" title={title}>{title}</span>
          <button
            type="button"
            className={`meeting-multi-pill ${hasRaisedHandsAnywhere ? 'has-hands' : ''}`}
            onClick={() => setIsParticipantsModalOpen(true)}
            data-testid="badge-multi-participants"
            title="Abrir lista de participantes e moderação"
          >
            <Users size={12} />
            {totalParticipants} {totalParticipants === 1 ? 'participante' : 'participantes'}
            {hasRaisedHandsAnywhere && <span className="pill-hand-indicator">✋</span>}
          </button>

          {isRecording && (
            <span className="meeting-recording-badge" data-testid="recording-status-badge">
              <span className="rec-dot" />
              GRAVANDO {formatTimer(recordingSeconds)}
            </span>
          )}
        </div>

        <div className="live-meeting-actions">
          {onToggleChat && (
            <button
              type="button"
              className={`btn-meeting-action ${isChatOpen ? 'active' : ''}`}
              onClick={onToggleChat}
              data-testid="btn-topbar-toggle-chat"
              title={isChatOpen ? 'Recolher chat' : 'Abrir chat'}
            >
              <MessageSquare size={14} />
              <span>{isChatOpen ? 'Recolher Chat' : 'Abrir Chat'}</span>
            </button>
          )}

          <button
            type="button"
            className={`btn-meeting-action ${copied ? 'copied' : ''}`}
            onClick={handleCopyLink}
            data-testid="btn-copy-meet-link"
            title="Copiar link de convite"
          >
            {copied ? <Check size={14} /> : <UserPlus size={14} />}
            <span>{copied ? 'Link Copiado!' : 'Convidar'}</span>
          </button>

          <button
            type="button"
            className="btn-meeting-action"
            onClick={handleToggleFullscreen}
            data-testid="btn-external-meet-tab"
            title={isFullscreen ? 'Restaurar' : 'Tela Cheia'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{isFullscreen ? 'Restaurar' : 'Tela Cheia'}</span>
          </button>
        </div>
      </div>

      {/* Palco Principal */}
      <div className="meet-stage-area">
        {isSharingScreen && (
          <div className="meet-screenshare-banner" data-testid="screenshare-active-banner">
            <span>🖥️ Você está compartilhando sua tela</span>
            <button
              type="button"
              className="btn-stop-screenshare"
              onClick={handleToggleScreenShare}
              data-testid="btn-stop-screenshare"
            >
              Parar apresentação
            </button>
          </div>
        )}

        <div className="meet-grid-stage" data-testid="meet-grid-stage">
          {isSharingScreen && (
            <div className="meet-participant-tile" data-testid="meet-screenshare-tile">
              <video
                ref={(el) => { screenVideoRef.current = el; attachStream(el, screenStreamRef.current); }}
                autoPlay playsInline muted className="meet-tile-screenshare"
              />
              <div className="meet-tile-label">Tela de {userName}</div>
            </div>
          )}

          {/* Tile Local */}
          <MeetParticipantTile
            isLocal={true}
            peer={{ id: peerId, name: userName, stream: cameraStreamRef.current }}
            localCameraOn={cameraOn}
            localMicOn={micOn}
            isLocalHandRaised={isLocalHandRaised}
            isLocalAdmin={Boolean(isSuperAdmin || isLocalAdmin)}
            canModerate={canModerate}
            onAttachStream={attachStream}
          />

          {/* Tiles Remotos */}
          {remotePeers.map((peer) => (
            <MeetParticipantTile
              key={peer.id}
              isLocal={false}
              peer={peer}
              canModerate={canModerate}
              onAttachStream={attachStream}
              onMuteRemotePeer={muteRemotePeer}
              onLowerHand={lowerPeerHand}
            />
          ))}
        </div>
      </div>

      {/* Banner de Gravação Concluída */}
      {recordedVideoUrl && (
        <div className="meet-recording-saved-bar" data-testid="recording-saved-banner">
          <span>✅ Gravação finalizada!</span>
          <a
            href={recordedVideoUrl}
            download={`reuniao-${slug}.webm`}
            className="meet-download-rec-link"
            data-testid="download-recording-link"
          >
            <Download size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: -2 }} />
            Baixar Gravação
          </a>
        </div>
      )}

      {/* Dock Inferior de Controles */}
      <MeetControlsDock
        micOn={micOn}
        onToggleMic={() => setMicOn((prev) => !prev)}
        cameraOn={cameraOn}
        onToggleCamera={() => setCameraOn((prev) => !prev)}
        noiseSuppressionOn={noiseSuppressionOn}
        onToggleNoiseSuppression={handleToggleNoiseSuppression}
        isSharingScreen={isSharingScreen}
        onToggleScreenShare={handleToggleScreenShare}
        isRecording={isRecording}
        onToggleRecording={handleToggleRecording}
        isHandRaised={isLocalHandRaised}
        onToggleHandRaise={handleToggleHandRaise}
        hasRaisedHandsAnywhere={hasRaisedHandsAnywhere}
        totalParticipants={totalParticipants}
        onOpenParticipantsModal={() => setIsParticipantsModalOpen(true)}
        isChatOpen={isChatOpen}
        onToggleChat={onToggleChat}
        onLeave={handleHangup}
      />

      {/* Modal de Participantes e Moderação */}
      <MeetParticipantsModal
        isOpen={isParticipantsModalOpen}
        onClose={() => setIsParticipantsModalOpen(false)}
        localUser={{
          name: userName,
          micOn,
          handRaised: isLocalHandRaised,
        }}
        remotePeers={remotePeers}
        isLocalAdmin={isLocalAdmin}
        isSuperAdmin={isSuperAdmin}
        onPromoteAdmin={promotePeerToAdmin}
        onMutePeer={muteRemotePeer}
        onRequestUnmutePeer={requestUnmuteRemotePeer}
        onLowerHand={lowerPeerHand}
      />
    </div>
  );
}
