import { useState, useEffect, useRef } from 'react';
import { toggleReactionInList, mapChatHistoryItem } from './webrtcSignalingHelpers';
import usePeerConnectionsP2P from './usePeerConnectionsP2P';
import useMeetingActions from './useMeetingActions';

/**
 * Hook customizado para gerenciar a sinalização WebSocket, estado da sala e conexões P2P WebRTC
 * na sala de reunião ao vivo (LiveFlow Meet).
 */
export default function useLiveMeetingWebRTC({
  slug,
  userName,
  userPhone = '',
  localAvatarUrl = '',
  leadId = '',
  localStream,
  initialIsAdmin = false,
  onModeratorMute,
  onModeratorUnmuteRequest,
  onHandRaisedToast,
  onSuperAdminTransferred,
  onMeetingEndedByHost,
  onScreenSharePermissionChanged,
  onConnectionError,
  onMeetReaction,
  onPanicRedirect,
  onSpotlightChanged,
  onVideoInjectionChanged,
  disableP2PMedia = false,
}) {
  const [remotePeers, setRemotePeers] = useState([]);
  const [spotlightPeerId, setSpotlightPeerId] = useState(null);
  const [injectedVideo, setInjectedVideo] = useState(null);
  const [waitingRoomStatus, setWaitingRoomStatus] = useState('none');
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [waitingPeers, setWaitingPeers] = useState([]);
  const [liveActivePoll, setLiveActivePoll] = useState(null);
  const [liveReleasedHandoutIds, setLiveReleasedHandoutIds] = useState([]);
  const [liveStickyAnnouncement, setLiveStickyAnnouncement] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [adminChatMessages, setAdminChatMessages] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isLocalHandRaised, setIsLocalHandRaised] = useState(false);
  const [isLocalSuperAdmin, setIsLocalSuperAdmin] = useState(Boolean(initialIsAdmin));
  const [isLocalAdmin, setIsLocalAdmin] = useState(Boolean(initialIsAdmin));
  const [canLocalShareScreen, setCanLocalShareScreen] = useState(Boolean(initialIsAdmin));
  const [roomStartedAt, setRoomStartedAt] = useState(() => Date.now());
  const [localPhone, setLocalPhone] = useState(userPhone || '');

  const peerIdRef = useRef(`peer-${Math.random().toString(36).slice(2, 9)}`);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const endedByHostRef = useRef(false);
  const peerNamesRef = useRef({});
  const peerPhonesRef = useRef({});
  const localPhoneRef = useRef(userPhone || '');
  const localAvatarRef = useRef(localAvatarUrl || '');
  const isLocalAdminRef = useRef(Boolean(initialIsAdmin));

  useEffect(() => { localAvatarRef.current = localAvatarUrl || ''; }, [localAvatarUrl]);
  useEffect(() => { isLocalAdminRef.current = Boolean(isLocalSuperAdmin || isLocalAdmin); }, [isLocalSuperAdmin, isLocalAdmin]);
  useEffect(() => {
    if (userPhone) {
      setLocalPhone(userPhone);
      localPhoneRef.current = userPhone;
    }
  }, [userPhone]);

  const peerId = peerIdRef.current;

  const {
    peerConnectionsRef,
    getOrCreatePeerConnection,
    sendOfferSafe,
    handleOfferMessage,
    handleAnswerMessage,
    handleIceCandidateMessage,
    syncScreenShareTrack,
    closePeerConnection,
    closeAllPeerConnections,
  } = usePeerConnectionsP2P({
    localPeerId: peerId,
    localStream,
    disableP2PMedia,
    wsRef,
    peerNamesRef,
    setRemotePeers,
  });

  const actions = useMeetingActions({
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
  });

  // Conexão WebSocket para Sinalização, Chat, Reações e Moderação (com reconexão automática)
  useEffect(() => {
    if (!slug || typeof window === 'undefined') return undefined;

    let isDisposed = false;
    endedByHostRef.current = false;
    reconnectAttemptRef.current = 0;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const extraParams = `${leadId ? `&lead_id=${encodeURIComponent(leadId)}` : ''}${userPhone ? `&phone=${encodeURIComponent(userPhone)}` : ''}`;
    const wsUrl = `${protocol}//${host}/api/v1/webinars/public/${slug}/ws?peer_id=${peerId}&user_name=${encodeURIComponent(userName || 'Participante')}${extraParams}`;

    const handleSocketMessage = async (ws, event) => {
      try {
        const data = JSON.parse(event.data);
        if (!data || !data.type) return;

        if (data.type === 'waiting_room_pending') {
          setWaitingRoomStatus('waiting');
          return;
        }

        if (data.type === 'waiting_room_rejected') {
          endedByHostRef.current = true;
          setWaitingRoomStatus('rejected');
          return;
        }

        if (data.type === 'waiting_peer_joined' && data.peer) {
          setWaitingPeers((prev) => [...prev.filter((p) => p.peer_id !== data.peer.peer_id), data.peer]);
          if (onConnectionError) onConnectionError(`⏳ ${data.peer.user_name || 'Participante'} está aguardando na sala de espera.`);
          return;
        }

        if (data.type === 'waiting_peer_removed' && data.peer_id) {
          setWaitingPeers((prev) => prev.filter((p) => p.peer_id !== data.peer_id));
          return;
        }

        if (data.type === 'waiting_room_toggled') {
          setWaitingRoomEnabled(Boolean(data.enabled));
          return;
        }

        if (data.type === 'live_poll_updated') {
          setLiveActivePoll(data.poll || null);
          return;
        }

        if (data.type === 'live_handouts_updated') {
          setLiveReleasedHandoutIds(Array.isArray(data.released_ids) ? data.released_ids : []);
          return;
        }

        if (data.type === 'live_sticky_updated') {
          setLiveStickyAnnouncement(data.announcement || null);
          return;
        }

        if (data.type === 'chat_message_edited' && data.message_id) {
          const updater = (prev) => prev.map((m) => (m.id === data.message_id ? { ...m, text: data.text, edited: true } : m));
          if (data.is_admin_channel) setAdminChatMessages(updater);
          else setChatMessages(updater);
          return;
        }

        if (data.type === 'chat_message_deleted' && data.message_id) {
          const updater = (prev) => prev.filter((m) => m.id !== data.message_id && m.parentId !== data.message_id);
          if (data.is_admin_channel) setAdminChatMessages(updater);
          else setChatMessages(updater);
          return;
        }

        if (data.type === 'room_peers') {
          setWaitingRoomStatus('none');
          if (data.waiting_room_enabled !== undefined) setWaitingRoomEnabled(Boolean(data.waiting_room_enabled));
          if (Array.isArray(data.waiting_peers)) setWaitingPeers(data.waiting_peers);
          const peers = data.peers || [];
          const isFirst = data.is_super_admin !== undefined ? Boolean(data.is_super_admin) : peers.length === 0;
          const resolvedSuperAdmin = Boolean(initialIsAdmin || isFirst);
          const resolvedAdmin = Boolean(initialIsAdmin || data.is_admin || resolvedSuperAdmin);
          const resolvedCanShare = Boolean(initialIsAdmin || data.can_share_screen || resolvedAdmin);
          setIsLocalSuperAdmin(resolvedSuperAdmin);
          setIsLocalAdmin(resolvedAdmin);
          isLocalAdminRef.current = resolvedAdmin;
          setCanLocalShareScreen(resolvedCanShare);
          if (data.room_started_at) setRoomStartedAt(Number(data.room_started_at));
          if (Array.isArray(data.chat_history)) setChatMessages(data.chat_history.map((m) => mapChatHistoryItem(m, userName)));
          if (Array.isArray(data.admin_chat_history)) setAdminChatMessages(data.admin_chat_history.map((m) => mapChatHistoryItem(m, userName)));
          if (localAvatarRef.current && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'media_state', avatar_url: localAvatarRef.current }));
          }
          if (data.phone) {
            setLocalPhone(data.phone);
            localPhoneRef.current = data.phone;
          }

          for (const p of peers) {
            peerNamesRef.current[p.peer_id] = p.user_name;
            if (p.phone) peerPhonesRef.current[p.peer_id] = p.phone;
            const pc = getOrCreatePeerConnection(p.peer_id, p.user_name);
            setRemotePeers((prev) => {
              const exists = prev.some((rp) => rp.id === p.peer_id);
              const meta = { isAdmin: Boolean(p.is_admin || p.is_super_admin), isSuperAdmin: Boolean(p.is_super_admin), canShareScreen: Boolean(p.can_share_screen || p.is_admin || p.is_super_admin), phone: p.phone || '', avatarUrl: p.avatar_url || '', cameraOn: p.camera_on !== undefined ? Boolean(p.camera_on) : true, micOn: p.mic_on !== undefined ? Boolean(p.mic_on) : true };
              if (exists) return prev.map((rp) => (rp.id === p.peer_id ? { ...rp, ...meta } : rp));
              return [...prev, { id: p.peer_id, name: p.user_name, stream: null, isMuted: false, handRaised: false, isHandRaised: false, ...meta }];
            });
            if (pc) {
              await sendOfferSafe(pc, p.peer_id);
            }
          }
        } else if (data.type === 'peer_joined') {
          peerNamesRef.current[data.peer_id] = data.user_name;
          if (data.phone) peerPhonesRef.current[data.peer_id] = data.phone;
          setRemotePeers((prev) => {
            if (prev.some((p) => p.id === data.peer_id)) return prev;
            return [...prev, { id: data.peer_id, name: data.user_name, phone: data.phone || '', avatarUrl: '', stream: null, cameraOn: true, micOn: true, isMuted: false, handRaised: false, isHandRaised: false, isAdmin: Boolean(data.is_admin || data.is_super_admin), isSuperAdmin: Boolean(data.is_super_admin), canShareScreen: Boolean(data.can_share_screen || data.is_admin || data.is_super_admin) }];
          });
          if (localAvatarRef.current && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'media_state', avatar_url: localAvatarRef.current }));
          }
        } else if (data.type === 'media_state') {
          if (data.user_name) peerNamesRef.current[data.from_peer] = data.user_name;
          if (data.phone !== undefined) peerPhonesRef.current[data.from_peer] = data.phone;
          setRemotePeers((prev) => prev.map((p) => (p.id === data.from_peer ? { ...p, name: data.user_name || p.name, phone: data.phone !== undefined ? data.phone : p.phone, cameraOn: data.camera_on !== undefined ? data.camera_on : p.cameraOn, micOn: data.mic_on !== undefined ? data.mic_on : p.micOn, isSharingScreen: data.screen_sharing !== undefined ? Boolean(data.screen_sharing) : p.isSharingScreen, avatarUrl: data.avatar_url !== undefined ? data.avatar_url : p.avatarUrl } : p)));
        } else if (data.type === 'offer') {
          await handleOfferMessage(data.from_peer, peerNamesRef.current[data.from_peer], data.sdp);
        } else if (data.type === 'answer') {
          await handleAnswerMessage(data.from_peer, data.sdp);
        } else if (data.type === 'ice_candidate') {
          await handleIceCandidateMessage(data.from_peer, data.candidate);
        } else if (data.type === 'peer_left') {
          closePeerConnection(data.peer_id);
          delete peerNamesRef.current[data.peer_id];
          setRemotePeers((prev) => prev.filter((p) => p.id !== data.peer_id));
          setSpotlightPeerId((prev) => (prev === data.peer_id ? null : prev));
        } else if (data.type === 'chat_message') {
          setChatMessages((prev) => [...prev, { id: data.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, authorName: data.user_name || 'Participante', authorPhone: data.phone || peerPhonesRef.current[data.from_peer] || '', text: data.text, parentId: data.parent_id || null, reactions: {}, isMe: false, timestamp: data.timestamp || Date.now() }]);
        } else if (data.type === 'admin_chat_message') {
          if (isLocalAdminRef.current) {
            setAdminChatMessages((prev) => [...prev, { id: data.id || `adm-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, authorName: data.user_name || 'Admin', authorPhone: data.phone || peerPhonesRef.current[data.from_peer] || '', text: data.text, parentId: data.parent_id || null, reactions: {}, isMe: false, timestamp: data.timestamp || Date.now() }]);
          }
        } else if (data.type === 'chat_reaction') {
          const actor = data.from_peer || data.user_name || 'peer';
          if (data.is_admin_channel) {
            if (isLocalAdminRef.current) setAdminChatMessages((prev) => toggleReactionInList(prev, data.message_id, data.emoji, actor));
          } else {
            setChatMessages((prev) => toggleReactionInList(prev, data.message_id, data.emoji, actor));
          }
        } else if (data.type === 'hand_raise') {
          const targetId = data.from_peer || data.target_peer;
          const isRaised = Boolean(data.is_raised);
          if (targetId === peerId) setIsLocalHandRaised(isRaised);
          else setRemotePeers((prev) => prev.map((p) => (p.id === targetId ? { ...p, handRaised: isRaised, isHandRaised: isRaised } : p)));
          if (isRaised && onHandRaisedToast) onHandRaisedToast(data.user_name || peerNamesRef.current[targetId] || 'Um participante');
        } else if (data.type === 'admin_role') {
          const newStatus = Boolean(data.is_admin);
          if (data.target_peer === peerId) {
            setIsLocalAdmin(newStatus);
            if (newStatus) setCanLocalShareScreen(true);
          }
          setRemotePeers((prev) => prev.map((p) => (p.id === data.target_peer ? { ...p, isAdmin: newStatus, canShareScreen: newStatus ? true : p.canShareScreen } : p)));
        } else if (data.type === 'screen_share_permission') {
          const allowed = Boolean(data.allowed);
          if (data.target_peer === peerId) {
            setCanLocalShareScreen(allowed);
            if (onScreenSharePermissionChanged) onScreenSharePermissionChanged(allowed);
          }
          setRemotePeers((prev) => prev.map((p) => (p.id === data.target_peer ? { ...p, canShareScreen: allowed } : p)));
        } else if (data.type === 'admin_chat_history_sync' && Array.isArray(data.messages)) {
          setAdminChatMessages(data.messages.map((m) => mapChatHistoryItem(m, userName)));
        } else if (data.type === 'super_admin_transferred') {
          const newHostId = data.new_super_admin_peer || data.target_peer;
          const prevHostId = data.previous_super_admin_peer || data.from_peer;
          if (newHostId === peerId) {
            setIsLocalSuperAdmin(true); setIsLocalAdmin(true); isLocalAdminRef.current = true;
          } else if (prevHostId === peerId) {
            setIsLocalSuperAdmin(false); setIsLocalAdmin(true); isLocalAdminRef.current = true;
          }
          setRemotePeers((prev) => prev.map((p) => (p.id === newHostId ? { ...p, isSuperAdmin: true, isAdmin: true } : p.id === prevHostId ? { ...p, isSuperAdmin: false, isAdmin: true } : { ...p, isSuperAdmin: false })));
          if (onSuperAdminTransferred) onSuperAdminTransferred(newHostId === peerId, data.new_super_admin_name || peerNamesRef.current[newHostId] || 'Um administrador', data.reason);
        } else if (data.type === 'meeting_ended_by_host') {
          endedByHostRef.current = true;
          closeAllPeerConnections();
          setRemotePeers([]);
          if (wsRef.current) { wsRef.current.close(); wsRef.current = null; }
          if (onMeetingEndedByHost) onMeetingEndedByHost(data.host_name || 'Super Admin');
        } else if (data.type === 'panic_redirect') {
          if (onPanicRedirect && data.target_url) onPanicRedirect({ targetUrl: data.target_url, reason: data.reason, triggeredBy: data.triggered_by });
        } else if (data.type === 'spotlight_peer') {
          const nextSpotlight = data.target_peer || null;
          setSpotlightPeerId(nextSpotlight);
          if (onSpotlightChanged) {
            onSpotlightChanged({
              targetPeerId: nextSpotlight,
              targetName: data.target_name || peerNamesRef.current[nextSpotlight] || '',
              isMe: nextSpotlight === peerId,
              triggeredBy: data.triggered_by || 'Administrador',
            });
          }
        } else if (data.type === 'video_injection') {
          if (data.action === 'play' && data.video_url) {
            const payload = {
              videoUrl: data.video_url,
              title: data.title || 'Vídeo em Transmissão',
              startedAtMs: Number(data.started_at_ms || Date.now()),
              triggeredBy: data.triggered_by || 'Apresentador',
            };
            setInjectedVideo(payload);
            if (onVideoInjectionChanged) onVideoInjectionChanged(payload);
          } else {
            setInjectedVideo(null);
            if (onVideoInjectionChanged) onVideoInjectionChanged(null);
          }
        } else if (data.type === 'moderator_mute') {
          if (data.target_peer === peerId || !data.target_peer) { if (onModeratorMute) onModeratorMute(data.moderator_name || 'Administrador'); }
          else setRemotePeers((prev) => prev.map((p) => (p.id === data.target_peer ? { ...p, micOn: false, isMuted: true } : p)));
        } else if (data.type === 'moderator_unmute_request') {
          if ((data.target_peer === peerId || !data.target_peer) && onModeratorUnmuteRequest) onModeratorUnmuteRequest(data.moderator_name || 'Administrador');
        } else if (data.type === 'meet_reaction' && onMeetReaction) {
          onMeetReaction(data);
        }
      } catch {}
    };

    const connectWs = () => {
      if (isDisposed || endedByHostRef.current) return;
      let socket;
      try {
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;
      } catch {
        return;
      }

      socket.onopen = () => {
        if (isDisposed) return;
        setIsConnected(true);
        setIsReconnecting(false);
        reconnectAttemptRef.current = 0;
      };

      socket.onmessage = (event) => handleSocketMessage(socket, event);

      socket.onclose = () => {
        setIsConnected(false);
        if (isDisposed || endedByHostRef.current) return;
        setIsReconnecting(true);
        const delay = Math.min(8000, Math.round(1500 * Math.pow(1.6, reconnectAttemptRef.current)));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = setTimeout(() => {
          connectWs();
        }, delay);
      };
    };

    connectWs();

    return () => {
      isDisposed = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      closeAllPeerConnections();
    };
  }, [slug, peerId, getOrCreatePeerConnection, sendOfferSafe, handleOfferMessage, handleAnswerMessage, handleIceCandidateMessage, closePeerConnection, closeAllPeerConnections, peerConnectionsRef]);

  const admitWaitingPeer = (targetPeerId) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'admit_waiting_peer', target_peer: targetPeerId }));
    }
  };

  const admitAllWaiting = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'admit_all_waiting' }));
    }
  };

  const rejectWaitingPeer = (targetPeerId) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reject_waiting_peer', target_peer: targetPeerId }));
    }
  };

  const toggleWaitingRoom = (enabled) => {
    setWaitingRoomEnabled(Boolean(enabled));
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'toggle_waiting_room', enabled: Boolean(enabled) }));
    }
  };

  const launchLivePoll = (poll) => {
    setLiveActivePoll(poll);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'live_poll_launch', poll }));
    }
  };

  const closeLivePoll = () => {
    setLiveActivePoll(null);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'live_poll_close' }));
    }
  };

  const toggleLiveHandout = (handoutId, released) => {
    setLiveReleasedHandoutIds((prev) => (released ? [...new Set([...prev, handoutId])] : prev.filter((id) => id !== handoutId)));
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'live_handout_toggle', handout_id: handoutId, released: Boolean(released) }));
    }
  };

  const toggleLiveStickyAnnouncement = (announcement) => {
    setLiveStickyAnnouncement(announcement || null);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'live_sticky_toggle', announcement: announcement || null }));
    }
  };

  const canShareScreen = Boolean(initialIsAdmin || isLocalSuperAdmin || isLocalAdmin || canLocalShareScreen);
  return {
    peerId,
    remotePeers,
    chatMessages,
    adminChatMessages,
    isConnected,
    isReconnecting,
    isLocalHandRaised,
    isLocalSuperAdmin,
    isLocalAdmin,
    canShareScreen,
    localPhone,
    roomStartedAt,
    spotlightPeerId,
    injectedVideo,
    waitingRoomStatus,
    waitingRoomEnabled,
    waitingPeers,
    liveActivePoll,
    liveReleasedHandoutIds,
    liveStickyAnnouncement,
    admitWaitingPeer,
    admitAllWaiting,
    rejectWaitingPeer,
    toggleWaitingRoom,
    launchLivePoll,
    closeLivePoll,
    toggleLiveHandout,
    toggleLiveStickyAnnouncement,
    syncScreenShareTrack,
    ...actions,
  };
}
