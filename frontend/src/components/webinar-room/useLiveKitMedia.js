import { useState, useEffect, useRef, useCallback } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';

/**
 * Gerencia a conexão SFU com o LiveKit (para chamadas com 100+ participantes).
 * Caso o servidor não esteja com LiveKit configurado, mantém livekitActive=false
 * para que a sala use automaticamente o fallback WebRTC P2P.
 */
export default function useLiveKitMedia({ slug, peerId, userName, localStream }) {
  const [livekitActive, setLivekitActive] = useState(false);
  const [livekitRemoteStreams, setLivekitRemoteStreams] = useState({});
  const [livekitSpeakingPeers, setLivekitSpeakingPeers] = useState([]);

  const roomRef = useRef(null);
  const publishedTracksRef = useRef(new Set());
  const screenPubRef = useRef(null);

  useEffect(() => {
    if (!slug || !peerId || typeof window === 'undefined') return undefined;
    let cancelled = false;
    let activeRoom = null;

    const rebuildPeerStreams = (room) => {
      const nextMap = {};
      room.remoteParticipants.forEach((participant) => {
        const tracks = [];
        participant.trackPublications.forEach((pub) => {
          if (pub.isSubscribed && pub.track?.mediaStreamTrack) {
            tracks.push(pub.track.mediaStreamTrack);
          }
        });
        if (tracks.length > 0 && typeof MediaStream !== 'undefined') {
          nextMap[participant.identity] = new MediaStream(tracks);
        }
      });
      setLivekitRemoteStreams(nextMap);
    };

    const connectToLiveKit = async () => {
      try {
        const res = await fetch(`/api/v1/webinars/public/${slug}/livekit-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ peer_id: peerId, user_name: userName || 'Participante' }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!data?.enabled || !data?.url || !data?.token || cancelled) return;

        const room = new Room({ adaptiveStream: true, dynacast: true });
        activeRoom = room;
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, () => rebuildPeerStreams(room));
        room.on(RoomEvent.TrackUnsubscribed, () => rebuildPeerStreams(room));
        room.on(RoomEvent.ParticipantDisconnected, () => rebuildPeerStreams(room));
        room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
          setLivekitSpeakingPeers(speakers.map((s) => s.identity));
        });

        await room.connect(data.url, data.token);
        if (cancelled) {
          room.disconnect();
          return;
        }
        setLivekitActive(true);
      } catch {
        // Fallback automático para WebRTC P2P
      }
    };

    connectToLiveKit();

    return () => {
      cancelled = true;
      publishedTracksRef.current.clear();
      screenPubRef.current = null;
      if (activeRoom) {
        try { activeRoom.disconnect(); } catch {}
      }
      if (roomRef.current === activeRoom) {
        roomRef.current = null;
      }
      setLivekitActive(false);
      setLivekitRemoteStreams({});
      setLivekitSpeakingPeers([]);
    };
  }, [slug, peerId]);

  // Publica trilhas locais de câmera e microfone com Simulcast quando o LiveKit estiver ativo
  useEffect(() => {
    const room = roomRef.current;
    if (!livekitActive || !room || !localStream) return;

    localStream.getTracks().forEach((track) => {
      if (!track || track.readyState !== 'live' || publishedTracksRef.current.has(track.id)) return;
      publishedTracksRef.current.add(track.id);
      room.localParticipant
        .publishTrack(track, {
          simulcast: track.kind === 'video',
          source: track.kind === 'video' ? Track.Source.Camera : Track.Source.Microphone,
        })
        .catch(() => {
          publishedTracksRef.current.delete(track.id);
        });
    });
  }, [localStream, livekitActive]);

  const syncLiveKitScreenTrack = useCallback(async (screenTrack) => {
    const room = roomRef.current;
    if (!livekitActive || !room) return;

    if (screenPubRef.current?.track) {
      try {
        await room.localParticipant.unpublishTrack(screenPubRef.current.track);
      } catch {}
      screenPubRef.current = null;
    }

    if (screenTrack) {
      try {
        screenPubRef.current = await room.localParticipant.publishTrack(screenTrack, {
          source: Track.Source.ScreenShare,
        });
      } catch {}
    }
  }, [livekitActive]);

  return {
    livekitActive,
    livekitRemoteStreams,
    livekitSpeakingPeers,
    syncLiveKitScreenTrack,
  };
}
