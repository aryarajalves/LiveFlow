import { useState, useEffect, useRef, useCallback } from 'react';

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

/**
 * Hook customizado para gerenciar a sinalização WebSocket e conexões P2P WebRTC
 * na sala de reunião ao vivo (LiveFlow Meet).
 */
export default function useLiveMeetingWebRTC({
  slug,
  userName,
  localStream,
  initialIsAdmin = false,
  onModeratorMute,
  onModeratorUnmuteRequest,
  onHandRaisedToast,
}) {
  const [remotePeers, setRemotePeers] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isLocalHandRaised, setIsLocalHandRaised] = useState(false);
  const [isLocalAdmin, setIsLocalAdmin] = useState(Boolean(initialIsAdmin));

  const peerIdRef = useRef(`peer-${Math.random().toString(36).slice(2, 9)}`);
  const wsRef = useRef(null);
  const peerConnectionsRef = useRef({});
  const peerNamesRef = useRef({});

  const peerId = peerIdRef.current;

  // Cria ou recupera uma conexão RTCPeerConnection para um peer remoto
  const getOrCreatePeerConnection = useCallback((remotePeerId, remoteName) => {
    if (peerConnectionsRef.current[remotePeerId]) {
      return peerConnectionsRef.current[remotePeerId];
    }

    if (typeof window === 'undefined' || typeof window.RTCPeerConnection === 'undefined') {
      return null;
    }

    const pc = new window.RTCPeerConnection(RTC_CONFIG);
    peerConnectionsRef.current[remotePeerId] = pc;
    if (remoteName) {
      peerNamesRef.current[remotePeerId] = remoteName;
    }

    // Adiciona tracks de áudio e vídeo locais na conexão com o novo peer
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        try {
          pc.addTrack(track, localStream);
        } catch {
          // Trilha já adicionada
        }
      });
    }

    // Envia candidatos ICE para o peer remoto via WebSocket
    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'ice_candidate',
          to_peer: remotePeerId,
          candidate: event.candidate,
        }));
      }
    };

    // Recebe trilhas remotas de vídeo e áudio do participante
    pc.ontrack = (event) => {
      const remoteStream = event.streams && event.streams[0] ? event.streams[0] : new MediaStream([event.track]);
      const currentName = peerNamesRef.current[remotePeerId] || 'Participante';

      setRemotePeers((prev) => {
        const exists = prev.some((p) => p.id === remotePeerId);
        if (exists) {
          return prev.map((p) => (p.id === remotePeerId ? { ...p, stream: remoteStream, name: currentName } : p));
        }
        return [...prev, { id: remotePeerId, name: currentName, stream: remoteStream }];
      });
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        setRemotePeers((prev) => prev.filter((p) => p.id !== remotePeerId));
      }
    };

    return pc;
  }, [localStream]);

  // Sincroniza novas trilhas locais se a câmera/microfone alternar
  useEffect(() => {
    if (!localStream) return;
    Object.values(peerConnectionsRef.current).forEach((pc) => {
      if (!pc || pc.connectionState === 'closed') return;
      const senders = pc.getSenders ? pc.getSenders() : [];
      localStream.getTracks().forEach((track) => {
        const sender = senders.find((s) => s.track && s.track.kind === track.kind);
        if (sender) {
          sender.replaceTrack(track).catch(() => {});
        } else {
          try {
            pc.addTrack(track, localStream);
          } catch {
            // Ignora erro se já adicionado
          }
        }
      });
    });
  }, [localStream]);

  // Conexão WebSocket para Sinalização WebRTC
  useEffect(() => {
    if (!slug || typeof window === 'undefined') return undefined;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/api/v1/webinars/public/${slug}/ws?peer_id=${peerId}&user_name=${encodeURIComponent(userName || 'Participante')}`;

    let ws;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
    } catch {
      return undefined;
    }

    ws.onopen = () => {
      setIsConnected(true);
    };

    ws.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        if (!data || !data.type) return;

        if (data.type === 'room_peers') {
          // Lista de peers já presentes na sala: nós iniciamos a oferta SDP para cada um
          const peers = data.peers || [];
          for (const p of peers) {
            peerNamesRef.current[p.peer_id] = p.user_name;
            const pc = getOrCreatePeerConnection(p.peer_id, p.user_name);
            if (pc) {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'offer',
                  to_peer: p.peer_id,
                  sdp: offer,
                }));
              }
            }
          }
        } else if (data.type === 'peer_joined') {
          // Novo participante entrou na sala; registramos e ele enviará a oferta
          peerNamesRef.current[data.peer_id] = data.user_name;
          setRemotePeers((prev) => {
            if (prev.some((p) => p.id === data.peer_id)) return prev;
            return [
              ...prev,
              {
                id: data.peer_id,
                name: data.user_name,
                stream: null,
                cameraOn: true,
                micOn: true,
                isMuted: false,
                handRaised: false,
                isHandRaised: false,
                isAdmin: Boolean(data.is_admin),
              },
            ];
          });
        } else if (data.type === 'media_state') {
          // Atualiza estado de câmera e microfone do participante remoto
          setRemotePeers((prev) =>
            prev.map((p) =>
              p.id === data.from_peer
                ? { ...p, cameraOn: data.camera_on !== undefined ? data.camera_on : p.cameraOn, micOn: data.mic_on !== undefined ? data.mic_on : p.micOn }
                : p
            )
          );
        } else if (data.type === 'offer') {
          // Recebemos uma oferta SDP de outro participante
          const fromPeerId = data.from_peer;
          const pc = getOrCreatePeerConnection(fromPeerId, peerNamesRef.current[fromPeerId]);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({
                type: 'answer',
                to_peer: fromPeerId,
                sdp: answer,
              }));
            }
          }
        } else if (data.type === 'answer') {
          // Resposta SDP recebida
          const pc = peerConnectionsRef.current[data.from_peer];
          if (pc && pc.signalingState !== 'closed') {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          }
        } else if (data.type === 'ice_candidate') {
          // Candidato ICE recebido
          const pc = peerConnectionsRef.current[data.from_peer];
          if (pc && data.candidate) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
            } catch {
              // Ignora erro eventual de timing no ICE
            }
          }
        } else if (data.type === 'peer_left') {
          // Participante saiu da sala
          const leftPeerId = data.peer_id;
          if (peerConnectionsRef.current[leftPeerId]) {
            peerConnectionsRef.current[leftPeerId].close();
            delete peerConnectionsRef.current[leftPeerId];
          }
          delete peerNamesRef.current[leftPeerId];
          setRemotePeers((prev) => prev.filter((p) => p.id !== leftPeerId));
        } else if (data.type === 'chat_message') {
          // Mensagem recebida no chat da reunião em tempo real
          setChatMessages((prev) => [...prev, {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            authorName: data.user_name || 'Participante',
            text: data.text,
            isMe: false,
            timestamp: data.timestamp || Date.now(),
          }]);
        } else if (data.type === 'hand_raise') {
          // Evento de mão levantada transmitido na sala
          const targetId = data.from_peer || data.target_peer;
          const isRaised = Boolean(data.is_raised);
          if (targetId === peerId) {
            setIsLocalHandRaised(isRaised);
          } else {
            setRemotePeers((prev) =>
              prev.map((p) =>
                p.id === targetId ? { ...p, handRaised: isRaised, isHandRaised: isRaised } : p
              )
            );
          }
          if (isRaised && onHandRaisedToast) {
            const displayName = data.user_name || peerNamesRef.current[targetId] || 'Um participante';
            onHandRaisedToast(displayName);
          }
        } else if (data.type === 'admin_role') {
          // Promoção ou remoção de privilégio de administrador na live
          const targetPeer = data.target_peer;
          const newStatus = Boolean(data.is_admin);
          if (targetPeer === peerId) {
            setIsLocalAdmin(newStatus);
          }
          setRemotePeers((prev) =>
            prev.map((p) =>
              p.id === targetPeer ? { ...p, isAdmin: newStatus } : p
            )
          );
        } else if (data.type === 'moderator_mute') {
          // Comando de silenciamento emitido por um administrador
          if (data.target_peer === peerId || !data.target_peer) {
            if (onModeratorMute) {
              onModeratorMute(data.moderator_name || 'Administrador');
            }
          } else {
            setRemotePeers((prev) =>
              prev.map((p) =>
                p.id === data.target_peer ? { ...p, micOn: false, isMuted: true } : p
              )
            );
          }
        } else if (data.type === 'moderator_unmute_request') {
          // Solicitação de ativação de microfone emitida por um administrador
          if (data.target_peer === peerId || !data.target_peer) {
            if (onModeratorUnmuteRequest) {
              onModeratorUnmuteRequest(data.moderator_name || 'Administrador');
            }
          }
        }
      } catch {
        // Ignora pacotes corrompidos
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
    };

    return () => {
      if (ws) ws.close();
      Object.values(peerConnectionsRef.current).forEach((pc) => {
        if (pc) pc.close();
      });
      peerConnectionsRef.current = {};
    };
  }, [slug, peerId, userName, getOrCreatePeerConnection]);

  // Função para enviar mensagem no chat em tempo real via WebSocket
  const sendChatMessage = useCallback((text) => {
    if (!text || !text.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const msgData = {
      type: 'chat_message',
      user_name: userName || 'Participante',
      text: text.trim(),
      timestamp: Date.now(),
    };
    wsRef.current.send(JSON.stringify(msgData));

    // Adiciona na própria lista com isMe = true
    setChatMessages((prev) => [...prev, {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorName: userName || 'Participante',
      text: text.trim(),
      isMe: true,
      timestamp: Date.now(),
    }]);
  }, [userName]);

  // Notifica os participantes remotos sobre ligar/desligar câmera ou microfone
  const sendMediaState = useCallback((cameraState, micState) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({
      type: 'media_state',
      camera_on: cameraState,
      mic_on: micState,
    }));
  }, []);

  // Alterna o estado de mão levantada local e transmite para todos
  const toggleLocalHandRaised = useCallback((forceValue) => {
    const nextState = forceValue !== undefined ? Boolean(forceValue) : !isLocalHandRaised;
    setIsLocalHandRaised(nextState);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'hand_raise',
        is_raised: nextState,
        user_name: userName || 'Participante',
      }));
    }
    return nextState;
  }, [isLocalHandRaised, userName]);

  // Modera permissão de administrador na chamada
  const promotePeerToAdmin = useCallback((targetPeerId, targetNameOrStatus, maybeStatus) => {
    let status = true;
    let targetName = '';
    if (typeof targetNameOrStatus === 'boolean') {
      status = targetNameOrStatus;
    } else {
      targetName = targetNameOrStatus || '';
      if (maybeStatus !== undefined) status = Boolean(maybeStatus);
    }
    setRemotePeers((prev) =>
      prev.map((p) => (p.id === targetPeerId ? { ...p, isAdmin: status } : p))
    );
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'admin_role',
        to_peer: targetPeerId,
        target_peer: targetPeerId,
        is_admin: status,
        target_name: targetName,
      }));
    }
  }, []);

  // Moderador silencia microfone de um participante
  const muteRemotePeer = useCallback((targetPeerId, moderatorName) => {
    setRemotePeers((prev) =>
      prev.map((p) => (p.id === targetPeerId ? { ...p, micOn: false, isMuted: true } : p))
    );
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'moderator_mute',
        to_peer: targetPeerId,
        target_peer: targetPeerId,
        moderator_name: moderatorName || userName || 'Administrador',
      }));
    }
  }, [userName]);

  // Moderador solicita que um participante ative seu microfone
  const requestUnmuteRemotePeer = useCallback((targetPeerId, moderatorName) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'moderator_unmute_request',
        to_peer: targetPeerId,
        target_peer: targetPeerId,
        moderator_name: moderatorName || userName || 'Administrador',
      }));
    }
  }, [userName]);

  // Abaixa a mão de um participante
  const lowerPeerHand = useCallback((targetPeerId) => {
    if (targetPeerId === peerId) {
      toggleLocalHandRaised(false);
      return;
    }
    setRemotePeers((prev) =>
      prev.map((p) => (p.id === targetPeerId ? { ...p, handRaised: false, isHandRaised: false } : p))
    );
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'hand_raise',
        from_peer: targetPeerId,
        to_peer: targetPeerId,
        target_peer: targetPeerId,
        is_raised: false,
      }));
    }
  }, [peerId, toggleLocalHandRaised]);

  return {
    peerId,
    remotePeers,
    chatMessages,
    isConnected,
    isLocalHandRaised,
    isLocalAdmin,
    sendChatMessage,
    sendMediaState,
    toggleLocalHandRaised,
    promotePeerToAdmin,
    muteRemotePeer,
    requestUnmuteRemotePeer,
    lowerPeerHand,
  };
}
