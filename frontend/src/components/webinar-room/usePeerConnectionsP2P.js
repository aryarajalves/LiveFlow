import { useEffect, useRef, useCallback } from 'react';
import { RTC_CONFIG } from './webrtcSignalingHelpers';

/**
 * Gerencia conexões RTCPeerConnection P2P (usado quando o LiveKit SFU não está ativo).
 */
export default function usePeerConnectionsP2P({
  localPeerId = '',
  localStream,
  disableP2PMedia = false,
  wsRef,
  peerNamesRef,
  setRemotePeers,
}) {
  const peerConnectionsRef = useRef({});
  const makingOfferRef = useRef({});
  const localStreamRef = useRef(localStream);
  const disableP2PRef = useRef(Boolean(disableP2PMedia));

  const closeAllPeerConnections = useCallback(() => {
    Object.values(peerConnectionsRef.current).forEach((pc) => {
      if (pc) pc.close();
    });
    peerConnectionsRef.current = {};
    makingOfferRef.current = {};
  }, []);

  const closePeerConnection = useCallback((remotePeerId) => {
    const pc = peerConnectionsRef.current[remotePeerId];
    if (pc) {
      pc.close();
      delete peerConnectionsRef.current[remotePeerId];
    }
    delete makingOfferRef.current[remotePeerId];
  }, []);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    disableP2PRef.current = Boolean(disableP2PMedia);
    if (disableP2PMedia) {
      closeAllPeerConnections();
    }
  }, [disableP2PMedia, closeAllPeerConnections]);

  const getOrCreatePeerConnection = useCallback((remotePeerId, remoteName) => {
    if (disableP2PRef.current) return null;
    if (peerConnectionsRef.current[remotePeerId]) {
      return peerConnectionsRef.current[remotePeerId];
    }
    if (typeof window === 'undefined' || typeof window.RTCPeerConnection === 'undefined') {
      return null;
    }

    const pc = new window.RTCPeerConnection(RTC_CONFIG);
    pc._pendingIceCandidates = [];
    pc._remoteStream = null;
    peerConnectionsRef.current[remotePeerId] = pc;
    if (remoteName) {
      peerNamesRef.current[remotePeerId] = remoteName;
    }

    const activeStream = localStreamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        try {
          const sender = pc.addTrack(track, activeStream);
          if (sender) sender._kind = track.kind;
        } catch {}
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: 'ice_candidate', to_peer: remotePeerId, candidate: event.candidate })
        );
      }
    };

    pc.ontrack = (event) => {
      const baseStream = event.streams && event.streams[0] ? event.streams[0] : null;
      if (!pc._remoteStream) {
        pc._remoteStream =
          typeof MediaStream !== 'undefined'
            ? new MediaStream(baseStream ? baseStream.getTracks() : [event.track])
            : baseStream;
      } else if (typeof pc._remoteStream.addTrack === 'function') {
        const existingIds = new Set(pc._remoteStream.getTracks().map((t) => t.id));
        const incomingTracks = baseStream ? baseStream.getTracks() : [event.track];
        incomingTracks.forEach((track) => {
          if (track && !existingIds.has(track.id)) {
            pc._remoteStream.addTrack(track);
            existingIds.add(track.id);
          }
        });
      }
      const remoteStream = pc._remoteStream;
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
      // 'disconnected' é transitório no WebRTC; só remove em falha definitiva ou fechamento
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        setRemotePeers((prev) => prev.filter((p) => p.id !== remotePeerId));
      }
    };

    return pc;
  }, [wsRef, peerNamesRef, setRemotePeers]);

  const flushPendingIceCandidates = useCallback(async (pc) => {
    if (!pc || !pc._pendingIceCandidates?.length) return;
    const queue = pc._pendingIceCandidates.splice(0, pc._pendingIceCandidates.length);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {}
    }
  }, []);

  const sendOfferSafe = useCallback(async (pc, remotePeerId) => {
    if (!pc || pc.signalingState === 'closed' || makingOfferRef.current[remotePeerId]) return;
    if (pc.signalingState && pc.signalingState !== 'stable') return;
    makingOfferRef.current[remotePeerId] = true;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'offer', to_peer: remotePeerId, sdp: pc.localDescription || offer }));
      }
    } catch {} finally {
      makingOfferRef.current[remotePeerId] = false;
    }
  }, [wsRef]);

  const handleOfferMessage = useCallback(async (remotePeerId, remoteName, sdp) => {
    const pc = getOrCreatePeerConnection(remotePeerId, remoteName);
    if (!pc || pc.signalingState === 'closed') return;
    const polite = String(localPeerId) < String(remotePeerId);
    const offerCollision = Boolean(makingOfferRef.current[remotePeerId] || (pc.signalingState && pc.signalingState !== 'stable'));
    if (!polite && offerCollision) {
      return;
    }
    try {
      if (polite && offerCollision && pc.signalingState === 'have-local-offer') {
        try { await pc.setLocalDescription({ type: 'rollback' }); } catch {}
      }
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIceCandidates(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'answer', to_peer: remotePeerId, sdp: pc.localDescription || answer }));
      }
    } catch {}
  }, [getOrCreatePeerConnection, flushPendingIceCandidates, localPeerId, wsRef]);

  const handleAnswerMessage = useCallback(async (remotePeerId, sdp) => {
    const pc = peerConnectionsRef.current[remotePeerId];
    if (!pc || pc.signalingState === 'closed') return;
    // Ignora answers duplicadas ou fora de estado para evitar InvalidStateError
    if (pc.signalingState && pc.signalingState !== 'have-local-offer') return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIceCandidates(pc);
    } catch {}
  }, [flushPendingIceCandidates]);

  const handleIceCandidateMessage = useCallback(async (remotePeerId, candidate) => {
    if (!candidate) return;
    const pc = peerConnectionsRef.current[remotePeerId];
    if (!pc || pc.signalingState === 'closed') return;
    if (!pc.remoteDescription || !pc.remoteDescription.type) {
      pc._pendingIceCandidates = pc._pendingIceCandidates || [];
      pc._pendingIceCandidates.push(candidate);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  }, []);

  // Sincroniza novas trilhas locais e renegocia SDP quando o stream local atualiza
  useEffect(() => {
    if (!localStream || disableP2PRef.current) return;
    Object.entries(peerConnectionsRef.current).forEach(async ([remotePeerId, pc]) => {
      if (!pc || pc.connectionState === 'closed') return;
      const senders = pc.getSenders ? pc.getSenders() : [];
      let addedNewTrack = false;
      localStream.getTracks().forEach((track) => {
        const sender = senders.find((s) => (s.track && s.track.kind === track.kind) || s._kind === track.kind);
        if (sender) {
          sender._kind = track.kind;
          if (sender.replaceTrack) sender.replaceTrack(track).catch(() => {});
        } else {
          try {
            const added = pc.addTrack(track, localStream);
            if (added) added._kind = track.kind;
            addedNewTrack = true;
          } catch {}
        }
      });
      if (addedNewTrack) {
        await sendOfferSafe(pc, remotePeerId);
      }
    });
  }, [localStream, sendOfferSafe]);

  // Substitui ou adiciona a trilha de vídeo (tela <-> câmera) em todas as conexões P2P
  const syncScreenShareTrack = useCallback(async (screenVideoTrack, fallbackCameraTrack, streamObj) => {
    const targetTrack = screenVideoTrack || fallbackCameraTrack || null;
    for (const [remotePeerId, pc] of Object.entries(peerConnectionsRef.current)) {
      if (!pc || pc.connectionState === 'closed') continue;
      const senders = pc.getSenders ? pc.getSenders() : [];
      const videoSender = senders.find((s) => (s.track && s.track.kind === 'video') || s._kind === 'video');
      if (videoSender && videoSender.replaceTrack) {
        videoSender._kind = 'video';
        try { await videoSender.replaceTrack(targetTrack); } catch {}
      } else if (targetTrack) {
        try {
          const streamToUse = streamObj || (typeof MediaStream !== 'undefined' ? new MediaStream([targetTrack]) : null);
          const added = pc.addTrack(targetTrack, streamToUse);
          if (added) added._kind = 'video';
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            wsRef.current.send(JSON.stringify({ type: 'offer', to_peer: remotePeerId, sdp: offer }));
          }
        } catch {}
      }
    }
  }, [wsRef]);

  return {
    peerConnectionsRef,
    getOrCreatePeerConnection,
    sendOfferSafe,
    handleOfferMessage,
    handleAnswerMessage,
    handleIceCandidateMessage,
    syncScreenShareTrack,
    closePeerConnection,
    closeAllPeerConnections,
  };
}
