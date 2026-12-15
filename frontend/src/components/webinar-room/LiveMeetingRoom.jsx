import React, { useState, useEffect, useRef } from 'react';
import { useToast } from '../../context/ToastContext';
import useLiveMeetingWebRTC from './useLiveMeetingWebRTC';
import useLiveKitMedia from './useLiveKitMedia';
import useMeetReactions from './useMeetReactions';
import useMeetingLocalMedia from './useMeetingLocalMedia';
import useMeetingRecorder from './useMeetingRecorder';
import MeetTopbar from './MeetTopbar';
import MeetStageGrid from './MeetStageGrid';
import MeetLeaveModal from './MeetLeaveModal';
import MeetParticipantsModal from './MeetParticipantsModal';
import MeetControlsDock from './MeetControlsDock';
import MeetRecordingBanner from './MeetRecordingBanner';
import MeetRecordingSaveModal from './MeetRecordingSaveModal';
import MeetProfileModal from './MeetProfileModal';
import MeetPanicModal from './MeetPanicModal';
import MeetVideoInjectionModal from './MeetVideoInjectionModal';
import MeetInjectedVideoOverlay from './MeetInjectedVideoOverlay';
import './live-meeting-room.css';
import './meet-google-theme.css';

export default function LiveMeetingRoom({
  slug = 'sala-demonstracao',
  title = 'Reunião ao Vivo',
  userName = 'Participante',
  leadId = '',
  userPhone = '',
  isSuperAdmin = false,
  logoUrl,
  onLeave,
  onChatMessagesChange,
  registerChatSender,
  onAdminChatMessagesChange,
  registerAdminChatSender,
  registerChatReactor,
  onAdminStatusChange,
  isChatOpen = true,
  onToggleChat,
}) {
  const { addToast } = useToast();
  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isParticipantsModalOpen, setIsParticipantsModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isPanicModalOpen, setIsPanicModalOpen] = useState(false);
  const [isVideoInjectionModalOpen, setIsVideoInjectionModalOpen] = useState(false);
  const [displayUserName, setDisplayUserName] = useState(userName);
  const [sfuActive, setSfuActive] = useState(false);
  const [localAvatarUrl, setLocalAvatarUrl] = useState(() => {
    try { return sessionStorage.getItem(`liveflow_avatar_${slug}`) || localStorage.getItem('liveflow_user_avatar') || ''; } catch { return ''; }
  });

  const media = useMeetingLocalMedia({ slug, addToast });
  const { tileReactions, pushReaction } = useMeetReactions();

  const handleHangup = (leaveMeta = {}) => {
    media.stopAllMediaTracks();
    if (onLeave) onLeave(leaveMeta);
  };

  const {
    peerId, remotePeers, chatMessages, adminChatMessages, isConnected, isReconnecting, isLocalHandRaised, isLocalSuperAdmin, isLocalAdmin, canShareScreen, localPhone, roomStartedAt, spotlightPeerId, injectedVideo,
    sendChatMessage, sendAdminChatMessage, reactToChatMessage, sendMediaState, updateLocalProfile, syncScreenShareTrack, toggleLocalHandRaised, promotePeerToAdmin, transferSuperAdmin, setPeerScreenSharePermission, endMeetingForAll, muteRemotePeer, requestUnmuteRemotePeer, lowerPeerHand, sendMeetReaction, triggerPanicRedirect, spotlightPeer, injectVideoToRoom, stopInjectedVideo,
  } = useLiveMeetingWebRTC({
    slug, userName: displayUserName, leadId, userPhone, localAvatarUrl, localStream: media.localStream,
    initialIsAdmin: Boolean(isSuperAdmin), disableP2PMedia: sfuActive,
    onModeratorMute: (mod) => { media.setMicOn(false); addToast(`O administrador ${mod} silenciou o seu microfone.`, 'error'); },
    onModeratorUnmuteRequest: (mod) => { media.setMicOn(true); addToast(`🎙️ O administrador ${mod} ativou o seu microfone.`, 'info'); },
    onHandRaisedToast: (name) => addToast(`✋ ${name} levantou a mão para falar!`, 'info'),
    onSuperAdminTransferred: (isMeNow, newHostName, reason) => addToast(
      isMeNow ? (reason === 'disconnect' ? '👑 O Super Admin saiu e você assumiu como Super Admin da sala!' : '👑 Você recebeu o cargo de Super Admin da sala!') : `👑 ${newHostName} agora é o Super Admin da sala.`,
      isMeNow ? 'success' : 'info'
    ),
    onScreenSharePermissionChanged: (allowed) => {
      if (!allowed) {
        media.stopLocalScreenShare();
        addToast('Um administrador bloqueou seu compartilhamento de tela.', 'info');
      } else { addToast('🖥️ Um administrador liberou o compartilhamento de tela para você!', 'success'); }
    },
    onMeetingEndedByHost: (hostName) => { addToast(`A reunião foi encerrada pelo Super Admin (${hostName}).`, 'info'); handleHangup({ endedByHost: true, hostName }); },
    onConnectionError: (errorMsg) => addToast(errorMsg, 'error'),
    onMeetReaction: (data) => pushReaction(data.from_peer, data.emoji),
    onPanicRedirect: ({ targetUrl, reason }) => {
      addToast(reason || 'Redirecionando para a sala reserva...', 'info');
      media.stopAllMediaTracks();
      if (targetUrl && (targetUrl.startsWith('/live') || /^https?:\/\//i.test(targetUrl))) {
        window.location.assign(targetUrl);
      }
    },
    onSpotlightChanged: ({ targetPeerId, targetName, isMe, triggeredBy }) => {
      if (targetPeerId) {
        if (isMe) {
          media.setMicOn(true);
          addToast(`⭐ Você foi colocado no palco por ${triggeredBy}! Seu microfone foi liberado.`, 'success');
        } else {
          addToast(`⭐ ${targetName || 'Um participante'} entrou em destaque no palco.`, 'info');
        }
      } else {
        addToast(`Destaque no palco encerrado por ${triggeredBy}.`, 'info');
      }
    },
  });

  const { livekitActive, livekitRemoteStreams, livekitSpeakingPeers, syncLiveKitScreenTrack } = useLiveKitMedia({ slug, peerId, userName: displayUserName, localStream: media.localStream });
  useEffect(() => { setSfuActive(livekitActive); }, [livekitActive]);

  media.sendMediaStateRef.current = sendMediaState;
  media.syncScreenShareRef.current = syncScreenShareTrack;
  media.livekitScreenSyncRef.current = syncLiveKitScreenTrack;

  const isEffectiveAdmin = Boolean(isSuperAdmin || isLocalSuperAdmin || isLocalAdmin);
  const effectiveCanShareScreen = Boolean(isEffectiveAdmin || canShareScreen);

  useEffect(() => {
    if (isConnected && sendMediaState) sendMediaState(media.cameraOn, media.micOn, media.isSharingScreen);
  }, [media.cameraOn, media.micOn, media.isSharingScreen, isConnected, sendMediaState]);

  useEffect(() => { if (onChatMessagesChange) onChatMessagesChange(chatMessages); }, [chatMessages, onChatMessagesChange]);
  useEffect(() => { if (registerChatSender) registerChatSender(sendChatMessage); }, [registerChatSender, sendChatMessage]);
  useEffect(() => { if (onAdminChatMessagesChange) onAdminChatMessagesChange(adminChatMessages); }, [adminChatMessages, onAdminChatMessagesChange]);
  useEffect(() => { if (registerAdminChatSender) registerAdminChatSender(sendAdminChatMessage); }, [registerAdminChatSender, sendAdminChatMessage]);
  useEffect(() => { if (registerChatReactor) registerChatReactor(reactToChatMessage); }, [registerChatReactor, reactToChatMessage]);
  useEffect(() => { if (onAdminStatusChange) onAdminStatusChange(isEffectiveAdmin); }, [isEffectiveAdmin, onAdminStatusChange]);

  const recorder = useMeetingRecorder({
    slug, title, userName, containerRef,
    cameraStreamRef: media.cameraStreamRef, screenStreamRef: media.screenStreamRef, addToast,
  });

  const mergedRemotePeers = livekitActive ? remotePeers.map((p) => ({ ...p, stream: livekitRemoteStreams[p.id] || p.stream })) : remotePeers;
  const totalParticipants = 1 + mergedRemotePeers.length;
  const hasRaisedHandsAnywhere = Boolean(isLocalHandRaised || mergedRemotePeers.some((p) => p.handRaised));

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    } else if (containerRef.current && containerRef.current.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    }
  };

  return (
    <div ref={containerRef} className={`live-meeting-container ${isFullscreen ? 'is-fullscreen' : ''}`} data-testid="live-meeting-room">
      <MeetTopbar
        slug={slug} title={title} logoUrl={logoUrl} roomStartedAt={roomStartedAt}
        isModerator={isEffectiveAdmin} isReconnecting={isReconnecting}
        totalParticipants={totalParticipants} hasRaisedHandsAnywhere={hasRaisedHandsAnywhere}
        isRecording={recorder.isRecording} formattedRecTime={recorder.formatTimer(recorder.recordingSeconds)}
        isChatOpen={isChatOpen} isFullscreen={isFullscreen}
        onOpenParticipants={() => setIsParticipantsModalOpen(true)}
        onToggleChat={onToggleChat} onToggleFullscreen={handleToggleFullscreen}
      />

      <MeetInjectedVideoOverlay
        injectedVideo={injectedVideo}
        canModerate={isEffectiveAdmin}
        onStop={stopInjectedVideo}
      />

      <MeetStageGrid
        isSharingScreen={media.isSharingScreen} canShareScreen={effectiveCanShareScreen}
        onToggleScreenShare={() => media.handleToggleScreenShare(effectiveCanShareScreen)}
        screenVideoRef={media.screenVideoRef} screenStream={media.screenStreamRef.current} attachStream={media.attachStream}
        peerId={peerId} userName={displayUserName} localAvatarUrl={localAvatarUrl}
        cameraStream={media.cameraStreamRef.current} cameraOn={media.cameraOn} micOn={media.micOn}
        isLocalHandRaised={isLocalHandRaised} isLocalAdmin={isEffectiveAdmin}
        backgroundBlurOn={media.backgroundBlurOn} onBlurStreamChange={media.handleBlurStreamChange} canModerate={isEffectiveAdmin} remotePeers={mergedRemotePeers}
        onMuteRemotePeer={muteRemotePeer} onRequestUnmutePeer={requestUnmuteRemotePeer} onLowerHand={lowerPeerHand}
        tileReactions={tileReactions} speakingPeers={livekitSpeakingPeers}
        spotlightPeerId={spotlightPeerId} onClearSpotlight={() => spotlightPeer(null, '')}
      />

      <MeetRecordingBanner
        slug={slug} recordedVideoUrl={recorder.recordedVideoUrl}
        recordingUploadState={recorder.recordingUploadState} onDismiss={recorder.dismissRecordedBanner}
      />

      <MeetControlsDock
        micOn={media.micOn} onToggleMic={() => media.setMicOn((prev) => !prev)}
        cameraOn={media.cameraOn} onToggleCamera={media.handleToggleCamera}
        noiseSuppressionOn={media.noiseSuppressionOn} onToggleNoiseSuppression={media.handleToggleNoiseSuppression}
        backgroundBlurOn={media.backgroundBlurOn} onToggleBackgroundBlur={media.handleToggleBackgroundBlur}
        isSharingScreen={media.isSharingScreen} canShareScreen={effectiveCanShareScreen}
        onToggleScreenShare={() => media.handleToggleScreenShare(effectiveCanShareScreen)}
        isRecording={recorder.isRecording} onToggleRecording={recorder.handleToggleRecording}
        isHandRaised={isLocalHandRaised}
        onToggleHandRaise={() => { const next = toggleLocalHandRaised(); addToast(next ? '✋ Você levantou a mão para falar.' : 'Você abaixou a mão.', 'info'); }}
        hasRaisedHandsAnywhere={hasRaisedHandsAnywhere} totalParticipants={totalParticipants} canViewParticipants={isEffectiveAdmin}
        onOpenParticipantsModal={() => setIsParticipantsModalOpen(true)} onOpenProfileModal={() => setIsProfileModalOpen(true)}
        onOpenPanicModal={() => setIsPanicModalOpen(true)}
        onOpenVideoInjectionModal={() => setIsVideoInjectionModalOpen(true)}
        isChatOpen={isChatOpen} onToggleChat={onToggleChat}
        onSendReaction={(emoji) => { pushReaction(peerId, emoji); sendMeetReaction(emoji); }}
        onLeave={() => (isLocalSuperAdmin ? setIsLeaveModalOpen(true) : handleHangup())}
      />

      <MeetLeaveModal
        isOpen={isLeaveModalOpen} remotePeersCount={mergedRemotePeers.length}
        onCancel={() => setIsLeaveModalOpen(false)}
        onLeaveAlone={() => { setIsLeaveModalOpen(false); handleHangup({ endedByHost: false }); }}
        onEndForAll={() => { setIsLeaveModalOpen(false); endMeetingForAll(); handleHangup({ endedByHost: true, hostName: userName }); }}
      />

      <MeetParticipantsModal
        isOpen={Boolean(isParticipantsModalOpen && isEffectiveAdmin)} onClose={() => setIsParticipantsModalOpen(false)}
        localUser={{ name: userName, phone: localPhone || userPhone, micOn: media.micOn, handRaised: isLocalHandRaised }}
        remotePeers={mergedRemotePeers} isLocalAdmin={isEffectiveAdmin} isSuperAdmin={isLocalSuperAdmin}
        onToggleLocalMic={() => media.setMicOn((prev) => !prev)}
        onPromoteAdmin={promotePeerToAdmin}
        onToggleScreenSharePermission={(pid, name, allowed) => {
          setPeerScreenSharePermission(pid, allowed);
          addToast(allowed ? `🖥️ Compartilhamento de tela liberado para ${name}.` : `Compartilhamento de tela bloqueado para ${name}.`, allowed ? 'success' : 'info');
        }}
        onTransferSuperAdmin={(peerIdToTransfer, peerName) => {
          transferSuperAdmin(peerIdToTransfer, peerName);
          addToast(`👑 Você transferiu o Super Admin para ${peerName} e continua como Admin da Live.`, 'success');
        }}
        onMutePeer={muteRemotePeer} onRequestUnmutePeer={requestUnmuteRemotePeer} onLowerHand={lowerPeerHand}
        spotlightPeerId={spotlightPeerId}
        onSpotlightPeer={(pid, name) => {
          spotlightPeer(pid, name);
          addToast(pid ? `⭐ ${name} foi colocado em destaque no palco!` : 'Participante devolvido à plateia.', pid ? 'success' : 'info');
        }}
      />

      <MeetRecordingSaveModal
        isOpen={Boolean(recorder.pendingRecording)} defaultTitle={`Gravação - ${title}`}
        durationSeconds={recorder.pendingRecording?.durationSec || 0}
        onSave={recorder.handleSavePendingRecording} onDiscard={recorder.discardPendingRecording}
      />

      <MeetProfileModal
        isOpen={isProfileModalOpen} initialName={displayUserName} initialPhone={localPhone || userPhone} initialAvatarUrl={localAvatarUrl}
        onClose={() => setIsProfileModalOpen(false)}
        onSave={({ name: nextName, phone: nextPhone, avatarUrl: nextAvatar }) => {
          setDisplayUserName(nextName);
          setLocalAvatarUrl(nextAvatar);
          try {
            if (nextAvatar) { sessionStorage.setItem(`liveflow_avatar_${slug}`, nextAvatar); localStorage.setItem('liveflow_user_avatar', nextAvatar); }
            else { sessionStorage.removeItem(`liveflow_avatar_${slug}`); localStorage.removeItem('liveflow_user_avatar'); }
          } catch {}
          updateLocalProfile({ name: nextName, phone: nextPhone, avatarUrl: nextAvatar });
          setIsProfileModalOpen(false);
          addToast('✅ Suas informações foram atualizadas!', 'success');
        }}
      />
      <MeetPanicModal
        isOpen={isPanicModalOpen}
        slug={slug}
        onClose={() => setIsPanicModalOpen(false)}
        onTriggerPanic={({ targetUrl, reason }) => {
          setIsPanicModalOpen(false);
          triggerPanicRedirect(targetUrl, reason);
        }}
      />
      <MeetVideoInjectionModal
        isOpen={isVideoInjectionModalOpen}
        onClose={() => setIsVideoInjectionModalOpen(false)}
        onStartVideo={({ videoUrl, title: vidTitle }) => {
          setIsVideoInjectionModalOpen(false);
          injectVideoToRoom(videoUrl, vidTitle);
          addToast(`🎬 Vídeo "${vidTitle}" iniciado para todos na sala!`, 'success');
        }}
      />
    </div>
  );
}
