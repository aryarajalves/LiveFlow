import { useCallback } from 'react';
import { toggleReactionInList } from './webrtcSignalingHelpers';

/**
 * Agrupa as ações enviadas pelo participante via WebSocket (chat, mídia, reações e moderação).
 */
export default function useMeetingActions({
  wsRef,
  peerId,
  userName,
  localPhoneRef,
  localAvatarRef,
  isLocalAdminRef,
  isLocalHandRaised,
  setIsLocalHandRaised,
  setLocalPhone,
  setChatMessages,
  setAdminChatMessages,
  setRemotePeers,
  setIsLocalSuperAdmin,
  setIsLocalAdmin,
  setSpotlightPeerId,
  setInjectedVideo,
  closeAllPeerConnections,
  onConnectionError,
}) {
  const sendChatMessage = useCallback((text, parentId = null) => {
    if (!text || !text.trim()) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      if (onConnectionError) onConnectionError('Conexão com a sala indisponível. Recarregue a página para enviar mensagens.');
      return;
    }
    const phoneVal = localPhoneRef.current || '';
    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    wsRef.current.send(JSON.stringify({ type: 'chat_message', id: msgId, parent_id: parentId || null, user_name: userName || 'Participante', phone: phoneVal, text: text.trim(), timestamp: Date.now() }));
    setChatMessages((prev) => [...prev, { id: msgId, parentId: parentId || null, reactions: {}, authorName: userName || 'Participante', authorPhone: phoneVal, text: text.trim(), isMe: true, timestamp: Date.now() }]);
  }, [wsRef, localPhoneRef, userName, onConnectionError, setChatMessages]);

  const sendAdminChatMessage = useCallback((text, parentId = null) => {
    if (!isLocalAdminRef.current || !text || !text.trim()) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      if (onConnectionError) onConnectionError('Conexão com a sala indisponível. Recarregue a página para enviar mensagens.');
      return;
    }
    const phoneVal = localPhoneRef.current || '';
    const msgId = `adm-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    wsRef.current.send(JSON.stringify({ type: 'admin_chat_message', id: msgId, parent_id: parentId || null, user_name: userName || 'Admin', phone: phoneVal, text: text.trim(), timestamp: Date.now() }));
    setAdminChatMessages((prev) => [...prev, { id: msgId, parentId: parentId || null, reactions: {}, authorName: userName || 'Admin', authorPhone: phoneVal, text: text.trim(), isMe: true, timestamp: Date.now() }]);
  }, [wsRef, isLocalAdminRef, localPhoneRef, userName, onConnectionError, setAdminChatMessages]);

  const reactToChatMessage = useCallback((messageId, emoji, isAdminChannel = false) => {
    if (!messageId || !emoji) return;
    if (isAdminChannel) {
      setAdminChatMessages((prev) => toggleReactionInList(prev, messageId, emoji, peerId));
    } else {
      setChatMessages((prev) => toggleReactionInList(prev, messageId, emoji, peerId));
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat_reaction', message_id: messageId, emoji, is_admin_channel: Boolean(isAdminChannel), user_name: userName || 'Participante' }));
    }
  }, [wsRef, peerId, userName, setAdminChatMessages, setChatMessages]);

  const editChatMessage = useCallback((messageId, newText, isAdminChannel = false) => {
    const cleaned = String(newText || '').trim();
    if (!messageId || !cleaned) return;
    const updater = (prev) => prev.map((m) => (m.id === messageId ? { ...m, text: cleaned, edited: true } : m));
    if (isAdminChannel) setAdminChatMessages(updater);
    else setChatMessages(updater);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat_message_edit', message_id: messageId, text: cleaned, is_admin_channel: Boolean(isAdminChannel), user_name: userName || 'Participante' }));
    }
  }, [wsRef, userName, setAdminChatMessages, setChatMessages]);

  const deleteChatMessage = useCallback((messageId, isAdminChannel = false) => {
    if (!messageId) return;
    const updater = (prev) => prev.filter((m) => m.id !== messageId && m.parentId !== messageId);
    if (isAdminChannel) setAdminChatMessages(updater);
    else setChatMessages(updater);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat_message_delete', message_id: messageId, is_admin_channel: Boolean(isAdminChannel), user_name: userName || 'Participante' }));
    }
  }, [wsRef, userName, setAdminChatMessages, setChatMessages]);

  const sendMediaState = useCallback((cameraState, micState, screenShareState) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const payload = { type: 'media_state', camera_on: cameraState, mic_on: micState };
    if (screenShareState !== undefined) payload.screen_sharing = Boolean(screenShareState);
    if (localAvatarRef.current) payload.avatar_url = localAvatarRef.current;
    wsRef.current.send(JSON.stringify(payload));
  }, [wsRef, localAvatarRef]);

  const toggleLocalHandRaised = useCallback((forceValue) => {
    const nextState = forceValue !== undefined ? Boolean(forceValue) : !isLocalHandRaised;
    setIsLocalHandRaised(nextState);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'hand_raise', is_raised: nextState, user_name: userName || 'Participante' }));
    }
    return nextState;
  }, [wsRef, isLocalHandRaised, userName, setIsLocalHandRaised]);

  const promotePeerToAdmin = useCallback((targetPeerId, targetNameOrStatus, maybeStatus) => {
    let status = true;
    let targetName = '';
    if (typeof targetNameOrStatus === 'boolean') {
      status = targetNameOrStatus;
    } else {
      targetName = targetNameOrStatus || '';
      if (maybeStatus !== undefined) status = Boolean(maybeStatus);
    }
    setRemotePeers((prev) => prev.map((p) => (p.id === targetPeerId ? { ...p, isAdmin: status } : p)));
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'admin_role', to_peer: targetPeerId, target_peer: targetPeerId, is_admin: status, target_name: targetName }));
    }
  }, [wsRef, setRemotePeers]);

  const transferSuperAdmin = useCallback((targetPeerId, targetName = '') => {
    if (!targetPeerId) return;
    setIsLocalSuperAdmin(false);
    setIsLocalAdmin(true);
    isLocalAdminRef.current = true;
    setRemotePeers((prev) =>
      prev.map((p) => (p.id === targetPeerId ? { ...p, isSuperAdmin: true, isAdmin: true } : { ...p, isSuperAdmin: false }))
    );
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'transfer_super_admin', to_peer: targetPeerId, target_peer: targetPeerId, target_name: targetName }));
    }
  }, [wsRef, isLocalAdminRef, setIsLocalSuperAdmin, setIsLocalAdmin, setRemotePeers]);

  const muteRemotePeer = useCallback((targetPeerId, moderatorName) => {
    setRemotePeers((prev) => prev.map((p) => (p.id === targetPeerId ? { ...p, micOn: false, isMuted: true } : p)));
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'moderator_mute', to_peer: targetPeerId, target_peer: targetPeerId, moderator_name: moderatorName || userName || 'Administrador' }));
    }
  }, [wsRef, userName, setRemotePeers]);

  const requestUnmuteRemotePeer = useCallback((targetPeerId, moderatorName) => {
    setRemotePeers((prev) => prev.map((p) => (p.id === targetPeerId ? { ...p, micOn: true, isMuted: false } : p)));
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'moderator_unmute_request', to_peer: targetPeerId, target_peer: targetPeerId, moderator_name: moderatorName || userName || 'Administrador' }));
    }
  }, [wsRef, userName, setRemotePeers]);

  const lowerPeerHand = useCallback((targetPeerId) => {
    if (targetPeerId === peerId) {
      toggleLocalHandRaised(false);
      return;
    }
    setRemotePeers((prev) => prev.map((p) => (p.id === targetPeerId ? { ...p, handRaised: false, isHandRaised: false } : p)));
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'hand_raise', from_peer: targetPeerId, to_peer: targetPeerId, target_peer: targetPeerId, is_raised: false }));
    }
  }, [wsRef, peerId, toggleLocalHandRaised, setRemotePeers]);

  const setPeerScreenSharePermission = useCallback((targetPeerId, allowed) => {
    const status = Boolean(allowed);
    setRemotePeers((prev) => prev.map((p) => (p.id === targetPeerId ? { ...p, canShareScreen: status } : p)));
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'screen_share_permission', target_peer: targetPeerId, allowed: status }));
    }
  }, [wsRef, setRemotePeers]);

  const endMeetingForAll = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'end_meeting_for_all' }));
    }
    closeAllPeerConnections();
    setRemotePeers([]);
  }, [wsRef, closeAllPeerConnections, setRemotePeers]);

  const updateLocalProfile = useCallback(({ name: nextName, phone: nextPhone, avatarUrl: nextAvatar }) => {
    if (nextAvatar !== undefined) localAvatarRef.current = nextAvatar || '';
    if (nextPhone !== undefined) {
      localPhoneRef.current = nextPhone || '';
      setLocalPhone(nextPhone || '');
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'media_state', user_name: nextName, phone: nextPhone || '', avatar_url: nextAvatar || '' }));
    }
  }, [wsRef, localAvatarRef, localPhoneRef, setLocalPhone]);

  const sendMeetReaction = useCallback((emoji) => {
    if (emoji && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'meet_reaction', emoji, user_name: userName || 'Participante' }));
    }
  }, [wsRef, userName]);

  const triggerPanicRedirect = useCallback((targetUrl, reason) => {
    if (targetUrl && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'panic_redirect', target_url: targetUrl, reason: reason || '' }));
    }
  }, [wsRef]);

  const spotlightPeer = useCallback((targetPeerId, targetName = '') => {
    const nextId = targetPeerId || null;
    if (setSpotlightPeerId) setSpotlightPeerId(nextId);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'spotlight_peer', target_peer: nextId, target_name: targetName || '' }));
    }
  }, [wsRef, setSpotlightPeerId]);

  const injectVideoToRoom = useCallback((videoUrl, title = 'Vídeo em Transmissão') => {
    const cleaned = String(videoUrl || '').trim();
    if (!/^https?:\/\/.+/i.test(cleaned)) return;
    const payload = { videoUrl: cleaned, title: String(title || 'Vídeo em Transmissão').trim(), startedAtMs: Date.now(), triggeredBy: userName || 'Apresentador' };
    if (setInjectedVideo) setInjectedVideo(payload);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'video_injection', action: 'play', video_url: cleaned, title: payload.title }));
    }
  }, [wsRef, userName, setInjectedVideo]);

  const stopInjectedVideo = useCallback(() => {
    if (setInjectedVideo) setInjectedVideo(null);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'video_injection', action: 'stop' }));
    }
  }, [wsRef, setInjectedVideo]);

  return {
    sendChatMessage,
    sendAdminChatMessage,
    reactToChatMessage,
    editChatMessage,
    deleteChatMessage,
    sendMediaState,
    toggleLocalHandRaised,
    promotePeerToAdmin,
    transferSuperAdmin,
    muteRemotePeer,
    requestUnmuteRemotePeer,
    lowerPeerHand,
    setPeerScreenSharePermission,
    endMeetingForAll,
    updateLocalProfile,
    sendMeetReaction,
    triggerPanicRedirect,
    spotlightPeer,
    injectVideoToRoom,
    stopInjectedVideo,
  };
}
