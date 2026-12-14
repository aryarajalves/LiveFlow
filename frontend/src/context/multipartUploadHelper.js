export const MULTIPART_THRESHOLD_BYTES = 8 * 1024 * 1024;
export const CHUNK_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_CONCURRENCY = 4;

export async function abortMultipartUpload(s3Key, uploadId, token) {
  if (!s3Key || !uploadId) return;
  try {
    await fetch('/api/v1/webinars/multipart-upload/abort', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ s3_key: s3Key, upload_id: uploadId }),
    });
  } catch {}
}

export async function uploadFileMultipart({
  file,
  token,
  onProgress,
  registerXhr,
  unregisterXhr,
  isCancelled,
  onSessionCreated,
}) {
  const partCount = Math.ceil(file.size / CHUNK_SIZE_BYTES);
  const resInit = await fetch('/api/v1/webinars/multipart-upload/initiate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      filename: file.name,
      content_type: file.type || 'video/mp4',
      part_count: partCount,
    }),
  });

  if (!resInit.ok) {
    const errPayload = await resInit.json().catch(() => ({}));
    throw new Error(errPayload.detail || 'Falha ao iniciar upload multipart no Backblaze B2.');
  }

  const initData = await resInit.json();
  const { upload_id: uploadId, s3_key: s3Key, public_url: publicUrl, part_urls: partUrls } = initData;
  if (onSessionCreated) onSessionCreated({ s3Key, uploadId });

  const loadedByPart = new Array(partCount).fill(0);
  const completedParts = [];
  let nextIdx = 0;
  let missingEtag = false;

  const emitTotalProgress = () => {
    const totalLoaded = loadedByPart.reduce((acc, v) => acc + v, 0);
    if (onProgress) onProgress(Math.min(file.size, totalLoaded), file.size);
  };

  const uploadSinglePart = (partInfo, arrayIdx) =>
    new Promise((resolve, reject) => {
      if (isCancelled()) return reject(new Error('__CANCELLED__'));
      const start = arrayIdx * CHUNK_SIZE_BYTES;
      const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
      const blob = file.slice(start, end);

      const xhr = new XMLHttpRequest();
      if (registerXhr) registerXhr(xhr);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          loadedByPart[arrayIdx] = ev.loaded;
          emitTotalProgress();
        }
      };

      xhr.onload = () => {
        if (unregisterXhr) unregisterXhr(xhr);
        if (xhr.status >= 200 && xhr.status < 300) {
          loadedByPart[arrayIdx] = blob.size;
          emitTotalProgress();
          const etag = xhr.getResponseHeader('ETag') || xhr.getResponseHeader('etag');
          if (!etag) {
            missingEtag = true;
            return reject(new Error('__MISSING_ETAG__'));
          }
          completedParts.push({ part_number: partInfo.part_number, etag: etag.trim() });
          resolve();
        } else {
          reject(new Error(`Falha na parte ${partInfo.part_number} (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => {
        if (unregisterXhr) unregisterXhr(xhr);
        reject(new Error(`Erro de rede na parte ${partInfo.part_number}.`));
      };

      xhr.onabort = () => {
        if (unregisterXhr) unregisterXhr(xhr);
        reject(new Error('__CANCELLED__'));
      };

      xhr.open('PUT', partInfo.upload_url, true);
      xhr.send(blob);
    });

  const worker = async () => {
    while (nextIdx < partUrls.length && !isCancelled() && !missingEtag) {
      const idx = nextIdx;
      nextIdx += 1;
      await uploadSinglePart(partUrls[idx], idx);
    }
  };

  try {
    const poolSize = Math.min(MAX_CONCURRENCY, partUrls.length);
    await Promise.all(Array.from({ length: poolSize }, () => worker()));
  } catch (err) {
    await abortMultipartUpload(s3Key, uploadId, token);
    if (missingEtag || err.message === '__MISSING_ETAG__') {
      return { fallbackSinglePut: true };
    }
    throw err;
  }

  if (isCancelled()) {
    await abortMultipartUpload(s3Key, uploadId, token);
    throw new Error('__CANCELLED__');
  }

  const resComplete = await fetch('/api/v1/webinars/multipart-upload/complete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ s3_key: s3Key, upload_id: uploadId, parts: completedParts }),
  });

  if (!resComplete.ok) {
    await abortMultipartUpload(s3Key, uploadId, token);
    const errPayload = await resComplete.json().catch(() => ({}));
    throw new Error(errPayload.detail || 'Falha ao finalizar upload multipart.');
  }

  return { fallbackSinglePut: false, publicUrl, s3Key };
}
