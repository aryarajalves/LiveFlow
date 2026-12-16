import { useEffect, useRef, useState } from 'react';

export default function useRecordingsWebSocket({
  targetId,
  onRecordingSaved,
  onRecordingRenamed,
  onRecordingDeleted,
}) {
  const [wsConnected, setWsConnected] = useState(false);
  const [uploadingRecording, setUploadingRecording] = useState(null);
  const callbacksRef = useRef({ onRecordingSaved, onRecordingRenamed, onRecordingDeleted });

  useEffect(() => {
    callbacksRef.current = { onRecordingSaved, onRecordingRenamed, onRecordingDeleted };
  }, [onRecordingSaved, onRecordingRenamed, onRecordingDeleted]);

  useEffect(() => {
    if (!targetId || typeof WebSocket === 'undefined') return undefined;
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (!token) return undefined;

    let active = true;
    let ws = null;
    let pingTimer = null;
    let reconnectTimer = null;

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/api/v1/webinars/${encodeURIComponent(targetId)}/recordings/ws?token=${encodeURIComponent(token)}`;
      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }

      ws.onopen = () => {
        if (!active) return;
        setWsConnected(true);
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'recording_uploading') {
            setUploadingRecording({
              recording_id: data.recording_id,
              title: data.title || 'Gravação da Reunião',
              recorded_by: data.recorded_by || 'Host',
              progress_percent: typeof data.progress_percent === 'number' ? data.progress_percent : null,
              current_part: data.current_part || null,
              total_parts: data.total_parts || null,
              elapsed_seconds: typeof data.elapsed_seconds === 'number' ? data.elapsed_seconds : null,
            });
          } else if (data.type === 'recording_upload_failed') {
            setUploadingRecording(null);
          } else if (data.type === 'recording_saved' && data.recording) {
            setUploadingRecording(null);
            callbacksRef.current.onRecordingSaved?.(data.recording);
          } else if (data.type === 'recording_renamed' && data.recording) {
            callbacksRef.current.onRecordingRenamed?.(data.recording);
          } else if (data.type === 'recording_deleted' && data.recording_id) {
            callbacksRef.current.onRecordingDeleted?.(data.recording_id);
          }
        } catch {
          // ignora payload inválido
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        reconnectTimer = window.setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        if (ws && ws.readyState === WebSocket.OPEN) ws.close();
      };
    };

    connect();

    return () => {
      active = false;
      setWsConnected(false);
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [targetId]);

  return { wsConnected, uploadingRecording };
}
