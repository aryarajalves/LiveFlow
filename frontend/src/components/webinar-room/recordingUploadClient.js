export const DEFAULT_MULTIPART_THRESHOLD_BYTES = 10 * 1024 * 1024; // 10 MB
export const DEFAULT_MULTIPART_PART_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (mínimo S3/B2 é 5 MB)

export function formatUploadBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

export function formatUploadDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function putBlobWithProgress(url, blob, { contentType, onProgress, useFetchFallback = false } = {}) {
  if (useFetchFallback || typeof XMLHttpRequest === 'undefined') {
    return fetch(url, {
      method: 'PUT',
      headers: contentType ? { 'Content-Type': contentType } : undefined,
      body: blob,
    }).then((res) => {
      if (res && res.ok) onProgress?.(blob.size || 0);
      return {
        ok: Boolean(res && res.ok),
        status: res?.status || 0,
        etag: res?.headers?.get?.('ETag') || res?.headers?.get?.('etag') || '',
      };
    });
  }

  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url, true);
      if (contentType) {
        xhr.setRequestHeader('Content-Type', contentType);
      }
      if (xhr.upload) {
        xhr.upload.onprogress = (evt) => {
          if (evt && evt.lengthComputable) {
            onProgress?.(evt.loaded);
          }
        };
      }
      xhr.onload = () => {
        const ok = xhr.status >= 200 && xhr.status < 300;
        if (ok) onProgress?.(blob.size || 0);
        const etag = xhr.getResponseHeader?.('ETag') || xhr.getResponseHeader?.('etag') || '';
        resolve({ ok, status: xhr.status, etag });
      };
      xhr.onerror = () => resolve({ ok: false, status: 0, etag: '' });
      xhr.onabort = () => resolve({ ok: false, status: 0, etag: '' });
      xhr.send(blob);
    } catch {
      resolve({ ok: false, status: 0, etag: '' });
    }
  });
}

function sendUploadStatusNotification(slug, payload) {
  try {
    fetch(`/api/v1/webinars/public/${slug}/recordings/upload-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {}
}

async function tryMultipartUpload({
  slug,
  filename,
  blob,
  partSizeBytes,
  maxPartRetries,
  emitProgress,
  putFn,
}) {
  const initRes = await fetch(`/api/v1/webinars/public/${slug}/recording-multipart/initiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, content_type: 'video/webm' }),
  });
  if (!initRes || !initRes.ok) return { handled: false };
  const initData = await initRes.json();
  if (!initData.b2_configured || !initData.upload_id || !initData.s3_key) {
    return { handled: true, success: false };
  }

  const effectivePartSize = Math.max(5 * 1024 * 1024, Number(initData.part_size_bytes) || partSizeBytes);
  const totalParts = Math.max(1, Math.ceil(blob.size / effectivePartSize));
  const completedParts = [];
  let completedBytes = 0;

  const abortUpload = async () => {
    try {
      await fetch(`/api/v1/webinars/public/${slug}/recording-multipart/abort`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ s3_key: initData.s3_key, upload_id: initData.upload_id }),
      });
    } catch {}
  };

  try {
    // Assina URLs em lotes de até 50 partes
    const urlMap = new Map();
    for (let start = 1; start <= totalParts; start += 50) {
      const batch = [];
      for (let p = start; p < start + 50 && p <= totalParts; p += 1) batch.push(p);
      const urlsRes = await fetch(`/api/v1/webinars/public/${slug}/recording-multipart/part-urls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ s3_key: initData.s3_key, upload_id: initData.upload_id, part_numbers: batch }),
      });
      if (!urlsRes || !urlsRes.ok) throw new Error('Falha ao assinar partes.');
      const urlsData = await urlsRes.json();
      for (const item of urlsData.parts || []) {
        urlMap.set(item.part_number, item.upload_url);
      }
    }

    for (let partNumber = 1; partNumber <= totalParts; partNumber += 1) {
      const startByte = (partNumber - 1) * effectivePartSize;
      const endByte = Math.min(blob.size, startByte + effectivePartSize);
      const chunk = blob.slice(startByte, endByte);
      const uploadUrl = urlMap.get(partNumber);
      if (!uploadUrl) throw new Error(`URL ausente para a parte ${partNumber}.`);

      let partResult = null;
      for (let attempt = 1; attempt <= maxPartRetries; attempt += 1) {
        partResult = await putFn(uploadUrl, chunk, {
          onProgress: (loadedInPart) => {
            emitProgress({
              uploadedBytes: Math.min(blob.size, completedBytes + loadedInPart),
              totalBytes: blob.size,
              currentPart: partNumber,
              totalParts,
              mode: 'multipart',
            });
          },
        });
        if (partResult && partResult.ok) break;
        if (attempt < maxPartRetries) {
          await new Promise((r) => setTimeout(r, 400 * attempt));
        }
      }

      if (!partResult || !partResult.ok) {
        await abortUpload();
        return { handled: false };
      }

      // Se o bucket B2 não expôs o header ETag via CORS, aborta e deixa o fallback PUT único assumir
      if (!partResult.etag) {
        await abortUpload();
        return { handled: false };
      }

      completedParts.push({ part_number: partNumber, etag: partResult.etag });
      completedBytes += chunk.size;
      emitProgress({
        uploadedBytes: completedBytes,
        totalBytes: blob.size,
        currentPart: partNumber,
        totalParts,
        mode: 'multipart',
      });
    }

    const completeRes = await fetch(`/api/v1/webinars/public/${slug}/recording-multipart/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        s3_key: initData.s3_key,
        upload_id: initData.upload_id,
        parts: completedParts,
      }),
    });
    if (!completeRes || !completeRes.ok) {
      await abortUpload();
      return { handled: false };
    }

    const completeData = await completeRes.json();
    return {
      handled: true,
      success: true,
      publicUrl: completeData.public_url || initData.public_url,
      s3Key: initData.s3_key,
    };
  } catch {
    await abortUpload();
    return { handled: false };
  }
}

export async function uploadRecordingToCloud({
  slug,
  title,
  customTitle,
  userName,
  blob,
  durationSec,
  localUrl,
  onProgress,
  multipartThresholdBytes = DEFAULT_MULTIPART_THRESHOLD_BYTES,
  partSizeBytes = DEFAULT_MULTIPART_PART_SIZE_BYTES,
  maxPartRetries = 3,
  putFn = putBlobWithProgress,
}) {
  const recId = `rec-${Date.now()}`;
  const finalTitle = (customTitle || `Gravação - ${title}`).trim();
  const safeSlug = finalTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `reuniao-${slug}`;
  const filename = `${safeSlug}-${Date.now()}.webm`;
  const totalBytes = blob?.size || 0;
  const startedAt = Date.now();
  let lastWsNotifyAt = 0;

  let finalVideoUrl = localUrl;
  let finalS3Key = '';
  let isB2 = false;

  const emitProgress = ({ uploadedBytes = 0, totalBytes: tb = totalBytes, currentPart = 1, totalParts = 1, mode = 'single', forceWs = false }) => {
    const safeTotal = Math.max(0, Number(tb) || 0);
    const safeLoaded = Math.min(safeTotal, Math.max(0, Number(uploadedBytes) || 0));
    const percent = safeTotal > 0 ? Math.min(100, Math.round((safeLoaded / safeTotal) * 100)) : 0;
    const remainingPercent = Math.max(0, 100 - percent);
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));

    onProgress?.({
      percent,
      remainingPercent,
      uploadedBytes: safeLoaded,
      totalBytes: safeTotal,
      currentPart,
      totalParts,
      mode,
    });

    const now = Date.now();
    if (forceWs || now - lastWsNotifyAt >= 1500) {
      lastWsNotifyAt = now;
      sendUploadStatusNotification(slug, {
        recording_id: recId,
        title: finalTitle,
        status: 'uploading',
        recorded_by: userName || 'Host',
        progress_percent: percent,
        uploaded_bytes: safeLoaded,
        total_bytes: safeTotal,
        current_part: currentPart,
        total_parts: totalParts,
        elapsed_seconds: elapsedSeconds,
      });
    }
  };

  // Notifica início imediato (0%) para a UI local e para a aba Gravações via WebSocket
  emitProgress({
    uploadedBytes: 0,
    totalBytes,
    currentPart: 1,
    totalParts: totalBytes > multipartThresholdBytes ? Math.ceil(totalBytes / partSizeBytes) : 1,
    mode: totalBytes > multipartThresholdBytes ? 'multipart' : 'single',
    forceWs: true,
  });

  try {
    let multipartDone = false;
    if (blob && blob.size > multipartThresholdBytes) {
      const mp = await tryMultipartUpload({
        slug,
        filename,
        blob,
        partSizeBytes,
        maxPartRetries,
        emitProgress,
        putFn,
      });
      if (mp.handled) {
        multipartDone = true;
        if (mp.success) {
          finalVideoUrl = mp.publicUrl || localUrl;
          finalS3Key = mp.s3Key || '';
          isB2 = true;
        }
      }
    }

    if (!multipartDone && blob && blob.size > 0) {
      const presignRes = await fetch(`/api/v1/webinars/public/${slug}/recording-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, content_type: 'video/webm' }),
      });
      if (presignRes && presignRes.ok) {
        const presignData = await presignRes.json();
        if (presignData.b2_configured && presignData.upload_url) {
          const putRes = await putFn(presignData.upload_url, blob, {
            contentType: 'video/webm',
            onProgress: (loaded) => {
              emitProgress({
                uploadedBytes: loaded,
                totalBytes: blob.size,
                currentPart: 1,
                totalParts: 1,
                mode: 'single',
              });
            },
          });
          if (putRes && putRes.ok) {
            finalVideoUrl = presignData.public_url || localUrl;
            finalS3Key = presignData.s3_key || '';
            isB2 = true;
          }
        }
      }
    }
  } catch {}

  if (isB2) {
    emitProgress({
      uploadedBytes: totalBytes,
      totalBytes,
      currentPart: totalBytes > multipartThresholdBytes ? Math.ceil(totalBytes / partSizeBytes) : 1,
      totalParts: totalBytes > multipartThresholdBytes ? Math.ceil(totalBytes / partSizeBytes) : 1,
      mode: totalBytes > multipartThresholdBytes ? 'multipart' : 'single',
    });
  }

  const recEntry = {
    id: recId,
    title: finalTitle,
    video_url: finalVideoUrl,
    s3_key: finalS3Key,
    duration_seconds: durationSec || 0,
    file_size_bytes: totalBytes,
    recorded_by: userName || 'Host',
    storage: isB2 ? 'backblaze_b2' : 'local',
    created_at: new Date().toISOString(),
  };

  try {
    const key = `hotwebinar_recordings_${slug}`;
    const prev = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify([recEntry, ...prev]));
  } catch {}

  try {
    await fetch(`/api/v1/webinars/public/${slug}/recordings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recEntry),
    });
  } catch {}

  return isB2 ? 'saved_b2' : 'saved_config';
}
