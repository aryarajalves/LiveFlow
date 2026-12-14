import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';
import { useToast } from './ToastContext';
import VideoUploadProgressModal from '../components/webinar-management/VideoUploadProgressModal';
import {
  MULTIPART_THRESHOLD_BYTES,
  uploadFileMultipart,
  abortMultipartUpload,
} from './multipartUploadHelper';

const VideoUploadContext = createContext(null);

const INITIAL_UPLOAD_STATE = {
  isOpen: false,
  webinarId: null,
  fileName: '',
  fileSize: 0,
  loadedBytes: 0,
  percent: 0,
  elapsedSeconds: 0,
  speedBytesPerSec: 0,
  etaSeconds: null,
  status: 'uploading',
  errorMessage: '',
  publicUrl: '',
  s3Key: '',
};

async function persistVideoOnWebinar(webinarId, publicUrl, s3Key) {
  if (!webinarId || typeof webinarId !== 'number') return false;
  const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
  if (!token) return false;
  try {
    const resGet = await fetch(`/api/v1/webinars/${webinarId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resGet.ok) return false;
    const current = await resGet.json();
    const resPut = await fetch(`/api/v1/webinars/${webinarId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: current.title,
        slug: current.slug,
        transmission_type: current.transmission_type || 'recorded',
        meet_url: current.meet_url || null,
        schedule_type: current.schedule_type || 'just_in_time',
        video_url: publicUrl,
        video_s3_key: s3Key || null,
        logo_url: current.logo_url || null,
        landing_page_config: current.landing_page_config || null,
        duration_seconds: current.duration_seconds || 2700,
        base_viewers: current.base_viewers || 350,
        status: current.status || 'active',
        chat_messages: (current.chat_messages || []).map((m) => ({
          offset_seconds: m.offset_seconds || 0,
          author_name: m.author_name || 'Participante',
          message_text: m.message_text || '',
          is_moderator: Boolean(m.is_moderator),
        })),
        offer: current.offers && current.offers.length > 0 ? {
          trigger_seconds: current.offers[0].trigger_seconds || 600,
          title: current.offers[0].title,
          description: current.offers[0].description,
          original_price: current.offers[0].original_price,
          promo_price: current.offers[0].promo_price,
          button_text: current.offers[0].button_text,
          checkout_url: current.offers[0].checkout_url,
          countdown_seconds: current.offers[0].countdown_seconds || 900,
          initial_spots: current.offers[0].initial_spots || 15,
        } : null,
      }),
    });
    return resPut.ok;
  } catch {
    return false;
  }
}

export function VideoUploadProvider({ children }) {
  const { addToast } = useToast();
  const [uploadState, setUploadState] = useState(INITIAL_UPLOAD_STATE);
  const activeXhrsRef = useRef(new Set());
  const multipartSessionRef = useRef(null);
  const cancelledRef = useRef(false);
  const timerRef = useRef(null);
  const startTimeRef = useRef(0);
  const statsRef = useRef({ loaded: 0, total: 0 });
  const targetWebinarIdRef = useRef(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const abortAllXhrs = useCallback(() => {
    activeXhrsRef.current.forEach((xhr) => {
      try { xhr.abort(); } catch {}
    });
    activeXhrsRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      abortAllXhrs();
    };
  }, [stopTimer, abortAllXhrs]);

  const calcStats = (loaded, total) => {
    const elapsed = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
    const speed = elapsed > 0 && loaded > 0 ? loaded / elapsed : 0;
    const remaining = Math.max(0, total - loaded);
    const eta = speed > 0 && remaining > 0 ? Math.round(remaining / speed) : null;
    return { elapsed, speed, eta };
  };

  const bindUploadTargetWebinar = useCallback((webinarId) => {
    targetWebinarIdRef.current = webinarId || null;
    setUploadState((prev) => ({ ...prev, webinarId: webinarId || null }));
  }, []);

  const cancelVideoUpload = useCallback(() => {
    cancelledRef.current = true;
    stopTimer();
    abortAllXhrs();
    if (multipartSessionRef.current) {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      abortMultipartUpload(multipartSessionRef.current.s3Key, multipartSessionRef.current.uploadId, token);
      multipartSessionRef.current = null;
    }
    targetWebinarIdRef.current = null;
    setUploadState(INITIAL_UPLOAD_STATE);
  }, [stopTimer, abortAllXhrs]);

  const finishSuccess = useCallback(async (publicUrl, s3Key) => {
    const boundId = targetWebinarIdRef.current;
    setUploadState((prev) => ({
      ...prev,
      percent: 100,
      status: 'success',
      publicUrl,
      s3Key,
    }));
    if (boundId) {
      await persistVideoOnWebinar(boundId, publicUrl, s3Key);
    }
    window.dispatchEvent(
      new CustomEvent('liveflow:webinar-video-uploaded', {
        detail: { webinarId: boundId, videoUrl: publicUrl, videoS3Key: s3Key },
      })
    );
    addToast('✅ Vídeo enviado para o Backblaze B2 com sucesso!', 'success');
    setTimeout(() => {
      setUploadState((prev) => (prev.status === 'success' ? INITIAL_UPLOAD_STATE : prev));
    }, 2000);
  }, [addToast]);

  const startVideoUpload = useCallback(async (file, { webinarId = null } = {}) => {
    if (!file) return;
    cancelledRef.current = false;
    multipartSessionRef.current = null;
    stopTimer();
    abortAllXhrs();

    targetWebinarIdRef.current = webinarId || null;
    statsRef.current = { loaded: 0, total: file.size };
    startTimeRef.current = Date.now();
    setUploadState({
      ...INITIAL_UPLOAD_STATE,
      isOpen: true,
      webinarId: webinarId || null,
      fileName: file.name,
      fileSize: file.size,
      status: 'uploading',
    });

    timerRef.current = setInterval(() => {
      const { loaded, total } = statsRef.current;
      const { elapsed, speed, eta } = calcStats(loaded, total);
      setUploadState((prev) => {
        if (!prev.isOpen || prev.status !== 'uploading') return prev;
        return { ...prev, elapsedSeconds: elapsed, speedBytesPerSec: speed, etaSeconds: eta };
      });
    }, 1000);

    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');

    try {
      // Arquivos > 8 MB usam Upload Multipart Paralelo (4 conexões simultâneas)
      if (file.size > MULTIPART_THRESHOLD_BYTES) {
        const mpResult = await uploadFileMultipart({
          file,
          token,
          onProgress: (loaded, total) => {
            statsRef.current = { loaded, total };
            const percent = Math.min(100, Math.round((loaded / total) * 100));
            const { elapsed, speed, eta } = calcStats(loaded, total);
            setUploadState((prev) => ({
              ...prev,
              loadedBytes: loaded,
              fileSize: total,
              percent,
              elapsedSeconds: elapsed,
              speedBytesPerSec: speed,
              etaSeconds: eta,
              status: 'uploading',
            }));
          },
          registerXhr: (xhr) => activeXhrsRef.current.add(xhr),
          unregisterXhr: (xhr) => activeXhrsRef.current.delete(xhr),
          isCancelled: () => cancelledRef.current,
          onSessionCreated: (sess) => { multipartSessionRef.current = sess; },
        });

        if (!mpResult.fallbackSinglePut) {
          stopTimer();
          multipartSessionRef.current = null;
          await finishSuccess(mpResult.publicUrl, mpResult.s3Key);
          return;
        }
      }

      // Single PUT para arquivos <= 8 MB ou fallback se bucket não expor ETag no CORS
      const resAuth = await fetch('/api/v1/webinars/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ filename: file.name, content_type: file.type || 'video/mp4' }),
      });

      if (!resAuth.ok) {
        stopTimer();
        const errPayload = await resAuth.json().catch(() => ({}));
        const msg = errPayload.detail || 'Falha ao autorizar upload no Backblaze B2.';
        setUploadState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
        addToast(msg, 'error');
        return;
      }

      const uploadData = await resAuth.json();
      const xhr = new XMLHttpRequest();
      activeXhrsRef.current.add(xhr);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          statsRef.current = { loaded: event.loaded, total: event.total };
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          const { elapsed, speed, eta } = calcStats(event.loaded, event.total);
          setUploadState((prev) => ({
            ...prev,
            loadedBytes: event.loaded,
            fileSize: event.total,
            percent,
            elapsedSeconds: elapsed,
            speedBytesPerSec: speed,
            etaSeconds: eta,
            status: 'uploading',
          }));
        }
      };

      xhr.onload = async () => {
        activeXhrsRef.current.delete(xhr);
        stopTimer();
        if (xhr.status >= 200 && xhr.status < 300) {
          await finishSuccess(uploadData.public_url, uploadData.s3_key);
        } else {
          const err = `Falha ao transferir para a nuvem Backblaze (HTTP ${xhr.status}).`;
          setUploadState((prev) => ({ ...prev, status: 'error', errorMessage: err }));
          addToast(err, 'error');
        }
      };

      xhr.onerror = () => {
        activeXhrsRef.current.delete(xhr);
        stopTimer();
        const err = 'Falha de conexão com o Backblaze B2. Verifique se o bucket e as regras de CORS estão ativas.';
        setUploadState((prev) => ({ ...prev, status: 'error', errorMessage: err }));
        addToast(err, 'error');
      };

      xhr.open('PUT', uploadData.upload_url, true);
      xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
      xhr.send(file);
    } catch (err) {
      stopTimer();
      if (err?.message === '__CANCELLED__') return;
      const msg = err?.message || 'Erro de rede ao tentar enviar o vídeo.';
      setUploadState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
      addToast(msg, 'error');
    }
  }, [stopTimer, abortAllXhrs, finishSuccess, addToast]);

  return (
    <VideoUploadContext.Provider value={{ uploadState, startVideoUpload, cancelVideoUpload, bindUploadTargetWebinar }}>
      {children}
      <VideoUploadProgressModal {...uploadState} defaultMinimized={true} onCancel={cancelVideoUpload} />
    </VideoUploadContext.Provider>
  );
}

export function useVideoUpload() {
  return useContext(VideoUploadContext);
}
