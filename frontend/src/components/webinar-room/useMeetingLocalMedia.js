import { useState, useEffect, useRef, useCallback } from 'react';
import { acquireCameraStream } from './webrtcSignalingHelpers';

/**
 * Gerencia câmera, microfone, supressor de ruído, desfoque de fundo e compartilhamento de tela locais.
 */
export default function useMeetingLocalMedia({ slug, addToast }) {
  const initialMediaPrefs = (() => {
    try { return JSON.parse(sessionStorage.getItem(`liveflow_media_prefs_${slug}`) || 'null'); } catch { return null; }
  })();

  const [micOn, setMicOn] = useState(() => (initialMediaPrefs?.micActive !== undefined ? Boolean(initialMediaPrefs.micActive) : true));
  const [cameraOn, setCameraOn] = useState(() => (initialMediaPrefs?.cameraActive !== undefined ? Boolean(initialMediaPrefs.cameraActive) : true));
  const [noiseSuppressionOn, setNoiseSuppressionOn] = useState(() => (initialMediaPrefs?.noiseSuppressionOn !== undefined ? Boolean(initialMediaPrefs.noiseSuppressionOn) : true));
  const [backgroundBlurOn, setBackgroundBlurOn] = useState(() => {
    if (initialMediaPrefs?.backgroundBlurOn !== undefined) return Boolean(initialMediaPrefs.backgroundBlurOn);
    try { return localStorage.getItem('liveflow_bg_blur') === 'true'; } catch { return false; }
  });
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [localStream, setLocalStream] = useState(null);

  const cameraStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const screenVideoRef = useRef(null);
  const cameraOnRef = useRef(cameraOn);
  const micOnRef = useRef(micOn);
  const sendMediaStateRef = useRef(null);
  const syncScreenShareRef = useRef(null);
  const livekitScreenSyncRef = useRef(null);

  const attachStream = useCallback((el, stream) => {
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
      el.play().catch(() => {});
    }
  }, []);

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

    const videoOptions = {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      aspectRatio: { ideal: 16 / 9 },
      frameRate: { ideal: 30, max: 30 },
    };

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: videoOptions, audio: audioOptions })
        .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: audioOptions }))
        .then((stream) => {
          if (isCancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          cameraStreamRef.current = stream;
          setLocalStream(stream);
          stream.getVideoTracks().forEach((t) => { t.enabled = cameraOnRef.current; });
          stream.getAudioTracks().forEach((t) => { t.enabled = micOnRef.current; });
        })
        .catch(() => {
          if (!isCancelled) {
            setCameraOn(false);
            navigator.mediaDevices.getUserMedia({ video: false, audio: audioOptions }).then((audioOnly) => {
              if (isCancelled) { audioOnly.getTracks().forEach((t) => t.stop()); return; }
              cameraStreamRef.current = audioOnly;
              setLocalStream(audioOnly);
              audioOnly.getAudioTracks().forEach((t) => { t.enabled = micOnRef.current; });
            }).catch(() => {});
          }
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

  useEffect(() => {
    cameraOnRef.current = cameraOn;
    micOnRef.current = micOn;
    if (cameraStreamRef.current) cameraStreamRef.current.getVideoTracks().forEach((t) => { t.enabled = cameraOn; });
    if (cameraStreamRef.current) cameraStreamRef.current.getAudioTracks().forEach((t) => { t.enabled = micOn; });
  }, [cameraOn, micOn]);

  const handleToggleCamera = useCallback(async () => {
    if (cameraOn) {
      cameraStreamRef.current?.getVideoTracks?.().forEach((t) => { t.enabled = false; });
      setCameraOn(false);
      return;
    }
    const nextStream = await acquireCameraStream(cameraStreamRef.current);
    if (!nextStream) {
      addToast('Não foi possível abrir a câmera. Verifique se ela não está em uso em outra aba ou aplicativo.', 'error');
      return;
    }
    if (nextStream !== cameraStreamRef.current) {
      cameraStreamRef.current = nextStream;
      setLocalStream(nextStream);
    }
    setCameraOn(true);
  }, [cameraOn, addToast]);

  const handleToggleNoiseSuppression = useCallback(() => {
    const nextState = !noiseSuppressionOn;
    setNoiseSuppressionOn(nextState);
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getAudioTracks().forEach((track) => {
        try { if (track.applyConstraints) track.applyConstraints({ noiseSuppression: nextState, echoCancellation: nextState, autoGainControl: nextState }); } catch {}
      });
    }
    addToast(nextState ? 'Supressor de ruído ativado (ruídos e ecos filtrados).' : 'Supressor de ruído desativado.', nextState ? 'success' : 'info');
  }, [noiseSuppressionOn, addToast]);

  const handleToggleBackgroundBlur = useCallback(() => {
    const nextBlur = !backgroundBlurOn;
    setBackgroundBlurOn(nextBlur);
    try { localStorage.setItem('liveflow_bg_blur', String(nextBlur)); } catch {}
    addToast(nextBlur ? '💧 Desfoque de fundo ativado.' : 'Desfoque de fundo desativado.', nextBlur ? 'success' : 'info');
  }, [backgroundBlurOn, addToast]);

  const stopLocalScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setIsSharingScreen(false);
    const camTrack = cameraStreamRef.current?.getVideoTracks?.()?.[0] || null;
    const hasLiveCam = Boolean(cameraOnRef.current && camTrack && camTrack.readyState === 'live');
    if (syncScreenShareRef.current) syncScreenShareRef.current(null, hasLiveCam ? camTrack : null, cameraStreamRef.current);
    if (livekitScreenSyncRef.current) livekitScreenSyncRef.current(null);
    if (sendMediaStateRef.current) sendMediaStateRef.current(hasLiveCam, micOnRef.current, false);
  }, []);

  const handleToggleScreenShare = useCallback(async (canShareScreen) => {
    if (isSharingScreen) {
      stopLocalScreenShare();
      return;
    }
    if (!canShareScreen) {
      addToast('Compartilhamento de tela disponível apenas após liberação de um administrador.', 'error');
      return;
    }
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        screenStreamRef.current = displayStream;
        setIsSharingScreen(true);
        const videoTrack = displayStream.getVideoTracks()[0];
        if (syncScreenShareRef.current) syncScreenShareRef.current(videoTrack, null, displayStream);
        if (livekitScreenSyncRef.current) livekitScreenSyncRef.current(videoTrack);
        if (sendMediaStateRef.current) sendMediaStateRef.current(cameraOnRef.current, micOnRef.current, true);
        if (videoTrack) videoTrack.onended = () => stopLocalScreenShare();
      } else {
        setIsSharingScreen(true);
        if (sendMediaStateRef.current) sendMediaStateRef.current(cameraOnRef.current, micOnRef.current, true);
      }
    } catch {}
  }, [isSharingScreen, stopLocalScreenShare, addToast]);

  const handleBlurStreamChange = useCallback((blurredStream) => {
    if (screenStreamRef.current) return;
    const blurredTrack = blurredStream?.getVideoTracks?.()?.[0] || null;
    const camTrack = cameraStreamRef.current?.getVideoTracks?.()?.[0] || null;
    if (syncScreenShareRef.current) {
      syncScreenShareRef.current(blurredTrack, camTrack, blurredStream || cameraStreamRef.current);
    }
    if (livekitScreenSyncRef.current) {
      livekitScreenSyncRef.current(blurredTrack || null);
    }
  }, []);

  const stopAllMediaTracks = useCallback(() => {
    [cameraStreamRef, screenStreamRef].forEach((ref) => {
      if (ref.current) {
        ref.current.getTracks().forEach((t) => t.stop());
        ref.current = null;
      }
    });
    setLocalStream(null);
  }, []);

  return {
    micOn, setMicOn, cameraOn, setCameraOn, noiseSuppressionOn, backgroundBlurOn,
    isSharingScreen, setIsSharingScreen, localStream,
    cameraStreamRef, screenStreamRef, screenVideoRef,
    sendMediaStateRef, syncScreenShareRef, livekitScreenSyncRef,
    attachStream, handleToggleCamera, handleToggleNoiseSuppression,
    handleToggleBackgroundBlur, handleBlurStreamChange, stopLocalScreenShare, handleToggleScreenShare, stopAllMediaTracks,
  };
}
