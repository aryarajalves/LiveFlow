import { useState, useEffect, useRef, useCallback } from 'react';
import { uploadRecordingToCloud } from './MeetRecordingBanner';
import { createMeetingStageRecordingStream } from './meetCanvasRecorder';

/**
 * Gerencia a gravação do palco da reunião (Canvas + áudio), cronômetro e envio para Backblaze B2.
 */
export default function useMeetingRecorder({
  slug,
  title,
  userName,
  containerRef,
  cameraStreamRef,
  screenStreamRef,
  addToast,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState(null);
  const [recordingUploadState, setRecordingUploadState] = useState('idle');
  const [recordingUploadProgress, setRecordingUploadProgress] = useState(null);
  const [pendingRecording, setPendingRecording] = useState(null);

  const mediaRecorderRef = useRef(null);
  const stopRecComposerRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordingSecondsRef = useRef(0);
  const uploadStartedAtRef = useRef(0);

  useEffect(() => {
    if (!isRecording) return undefined;
    const intervalId = setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1;
        recordingSecondsRef.current = next;
        return next;
      });
    }, 1000);
    return () => clearInterval(intervalId);
  }, [isRecording]);

  useEffect(() => {
    if (recordingUploadState !== 'uploading') return undefined;
    const timerId = setInterval(() => {
      const elapsed = Math.max(0, Math.floor((Date.now() - (uploadStartedAtRef.current || Date.now())) / 1000));
      setRecordingUploadProgress((prev) => {
        if (!prev) return prev;
        let eta = null;
        if (elapsed >= 1 && prev.uploadedBytes > 0 && prev.totalBytes > prev.uploadedBytes) {
          const bytesPerSec = prev.uploadedBytes / elapsed;
          if (bytesPerSec > 0) {
            eta = Math.max(1, Math.ceil((prev.totalBytes - prev.uploadedBytes) / bytesPerSec));
          }
        }
        return { ...prev, elapsedSeconds: elapsed, estimatedRemainingSeconds: eta };
      });
    }, 1000);
    return () => clearInterval(timerId);
  }, [recordingUploadState]);

  const formatTimer = useCallback(
    (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`,
    []
  );

  const handleSavePendingRecording = useCallback(async (customTitle) => {
    if (!pendingRecording) return;
    const { blob, durationSec } = pendingRecording;
    setPendingRecording(null);
    const localUrl = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '#gravacao-salva';
    setRecordedVideoUrl(localUrl);
    uploadStartedAtRef.current = Date.now();
    setRecordingUploadProgress({
      percent: 0,
      remainingPercent: 100,
      uploadedBytes: 0,
      totalBytes: blob?.size || 0,
      currentPart: 1,
      totalParts: 1,
      mode: 'single',
      elapsedSeconds: 0,
      estimatedRemainingSeconds: null,
    });
    setRecordingUploadState('uploading');
    const nextState = await uploadRecordingToCloud({
      slug,
      title,
      customTitle,
      userName,
      blob,
      durationSec,
      localUrl,
      onProgress: (info) => {
        const elapsed = Math.max(0, Math.floor((Date.now() - (uploadStartedAtRef.current || Date.now())) / 1000));
        let eta = null;
        if (elapsed >= 1 && info.uploadedBytes > 0 && info.totalBytes > info.uploadedBytes) {
          const bytesPerSec = info.uploadedBytes / elapsed;
          if (bytesPerSec > 0) {
            eta = Math.max(1, Math.ceil((info.totalBytes - info.uploadedBytes) / bytesPerSec));
          }
        }
        setRecordingUploadProgress({
          ...info,
          elapsedSeconds: elapsed,
          estimatedRemainingSeconds: eta,
        });
      },
    });
    const finalElapsed = Math.max(0, Math.floor((Date.now() - (uploadStartedAtRef.current || Date.now())) / 1000));
    setRecordingUploadProgress((prev) => (prev ? { ...prev, elapsedSeconds: finalElapsed, estimatedRemainingSeconds: 0 } : prev));
    setRecordingUploadState(nextState);
  }, [pendingRecording, slug, title, userName]);

  const handleToggleRecording = useCallback(() => {
    if (isRecording) {
      const dur = recordingSecondsRef.current || recordingSeconds;
      if (stopRecComposerRef.current) { stopRecComposerRef.current(); stopRecComposerRef.current = null; }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        setPendingRecording({ blob: new Blob(recordedChunksRef.current, { type: 'video/webm' }), durationSec: dur });
      }
      setIsRecording(false);
      return;
    }

    setRecordedVideoUrl(null);
    setRecordingUploadState('idle');
    setRecordingUploadProgress(null);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
    recordedChunksRef.current = [];

    const fallbackStream = screenStreamRef.current || cameraStreamRef.current;
    const stageEl = containerRef.current?.querySelector('[data-testid="meet-grid-stage"]') || null;
    const { stream: recStream, stopComposer } = createMeetingStageRecordingStream({
      stageElement: stageEl,
      containerElement: containerRef.current,
      cameraStream: cameraStreamRef.current,
      screenStream: screenStreamRef.current,
      fallbackStream,
      userName,
    });
    stopRecComposerRef.current = stopComposer;

    if (recStream && typeof MediaRecorder !== 'undefined') {
      try {
        const mimeCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
        const supportedMime = typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
          : null;
        const recorderOptions = { audioBitsPerSecond: 128000, videoBitsPerSecond: 4500000 };
        if (supportedMime) recorderOptions.mimeType = supportedMime;

        const recorder = new MediaRecorder(recStream, recorderOptions);
        recorder.ondataavailable = (e) => { if (e.data?.size > 0) recordedChunksRef.current.push(e.data); };
        recorder.onstop = () => {
          setPendingRecording({ blob: new Blob(recordedChunksRef.current, { type: 'video/webm' }), durationSec: recordingSecondsRef.current });
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      } catch {}
    }
    setIsRecording(true);
  }, [isRecording, recordingSeconds, screenStreamRef, cameraStreamRef, containerRef, userName]);

  const discardPendingRecording = useCallback(() => {
    setPendingRecording(null);
    addToast('Gravação descartada.', 'info');
  }, [addToast]);

  const dismissRecordedBanner = useCallback(() => setRecordedVideoUrl(null), []);

  return {
    isRecording,
    recordingSeconds,
    recordedVideoUrl,
    recordingUploadState,
    recordingUploadProgress,
    pendingRecording,
    formatTimer,
    handleToggleRecording,
    handleSavePendingRecording,
    discardPendingRecording,
    dismissRecordedBanner,
  };
}
