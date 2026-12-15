/**
 * Grava fielmente o que o participante vê no palco (grade inteira, tile maximizado ou tela compartilhada)
 * e mixa continuamente áudio local (microfone/aba) e remoto via Web Audio API sem cortes.
 */

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMediaFit(ctx, source, srcW, srcH, dx, dy, dw, dh, mode = 'cover', mirror = false) {
  if (!srcW || !srcH || !dw || !dh) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();

  const scale = mode === 'contain' ? Math.min(dw / srcW, dh / srcH) : Math.max(dw / srcW, dh / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const targetX = dx + (dw - drawW) / 2;
  const targetY = dy + (dh - drawH) / 2;

  if (mirror) {
    ctx.translate(dx + dw / 2, dy + dh / 2);
    ctx.scale(-1, 1);
    ctx.translate(-(dx + dw / 2), -(dy + dh / 2));
  }
  ctx.drawImage(source, targetX, targetY, drawW, drawH);
  ctx.restore();
}

function getTileVisualSource(tile) {
  const blurCanvas = tile.querySelector('canvas[data-testid$="-blur-canvas"]');
  if (blurCanvas && blurCanvas.width > 0 && blurCanvas.style?.opacity !== '0') {
    return { el: blurCanvas, w: blurCanvas.width, h: blurCanvas.height, isScreen: false, mirror: true };
  }
  const screenVideo = tile.querySelector('video.meet-tile-screenshare');
  if (screenVideo && screenVideo.readyState >= 2 && screenVideo.videoWidth > 0) {
    return { el: screenVideo, w: screenVideo.videoWidth, h: screenVideo.videoHeight, isScreen: true, mirror: false };
  }
  const camVideo = tile.querySelector('video.meet-tile-video');
  if (camVideo && camVideo.readyState >= 2 && camVideo.videoWidth > 0) {
    return { el: camVideo, w: camVideo.videoWidth, h: camVideo.videoHeight, isScreen: false, mirror: true };
  }
  return null;
}

function extractColorFromCss(bg) {
  if (!bg) return '#2563eb';
  const match = bg.match(/#[0-9a-fA-F]{3,8}|rgb\([^)]+\)/);
  return match ? match[0] : '#2563eb';
}

function drawTileContent(ctx, tile, x, y, w, h, fallbackName, isMaximized) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, 12);
  ctx.clip();

  ctx.fillStyle = '#1e1f22';
  ctx.fillRect(x, y, w, h);

  const source = getTileVisualSource(tile);
  if (source) {
    const mode = source.isScreen || isMaximized ? 'contain' : 'cover';
    drawMediaFit(ctx, source.el, source.w, source.h, x, y, w, h, mode, source.mirror);
  } else {
    const avatarImg = tile.querySelector('.meet-tile-avatar img');
    const avatarCircle = tile.querySelector('.meet-tile-avatar');
    const initials = (avatarCircle?.textContent || fallbackName || 'P').trim().slice(0, 2).toUpperCase();
    const radius = Math.max(22, Math.min(w, h) * 0.16);
    const cx = x + w / 2;
    const cy = y + h / 2;

    if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = extractColorFromCss(avatarCircle?.style?.background || avatarCircle?.style?.backgroundColor);
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(radius * 0.72)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials || 'P', cx, cy + 1);
    }
  }

  const labelEl = tile.querySelector('.meet-tile-label');
  const labelText = (labelEl?.textContent || fallbackName || '').trim().replace(/\s+/g, ' ');
  if (labelText) {
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillText(labelText, x + 13, y + h - 11);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(labelText, x + 12, y + h - 12);
  }

  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  drawRoundedRectPath(ctx, x, y, w, h, 12);
  ctx.stroke();
}

function createAudioMixer({ cameraStream, screenStream, fallbackStream, containerElement, stageElement }) {
  const AudioCtx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!AudioCtx) {
    const rawTracks = [];
    [cameraStream, screenStream, fallbackStream].forEach((s) => {
      s?.getAudioTracks?.().forEach((t) => {
        if (t.readyState === 'live' && !rawTracks.some((x) => x.id === t.id)) rawTracks.push(t);
      });
    });
    return { tracks: rawTracks, sync: () => {}, stop: () => {} };
  }

  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
    audioCtx.resume().catch(() => {});
  }
  const destination = audioCtx.createMediaStreamDestination();

  // Mantém fluxo contínuo de áudio mesmo no silêncio (evita cortes no buffer do MediaRecorder)
  let silentNode = null;
  try {
    const osc = audioCtx.createOscillator();
    const zeroGain = audioCtx.createGain();
    zeroGain.gain.value = 0;
    osc.connect(zeroGain);
    zeroGain.connect(destination);
    osc.start();
    silentNode = osc;
  } catch {}

  const connectedTrackIds = new Set();

  const connectStreamTracks = (stream) => {
    if (!stream || typeof stream.getAudioTracks !== 'function') return;
    stream.getAudioTracks().forEach((track) => {
      if (!track || track.readyState !== 'live' || connectedTrackIds.has(track.id)) return;
      connectedTrackIds.add(track.id);
      try {
        const mediaStream = typeof MediaStream !== 'undefined' ? new MediaStream([track]) : stream;
        const source = audioCtx.createMediaStreamSource(mediaStream);
        source.connect(destination);
      } catch {}
    });
  };

  const sync = () => {
    connectStreamTracks(cameraStream);
    connectStreamTracks(screenStream);
    connectStreamTracks(fallbackStream);
    const root = containerElement || stageElement;
    if (root && typeof root.querySelectorAll === 'function') {
      root.querySelectorAll('audio').forEach((audioEl) => {
        if (audioEl.srcObject) connectStreamTracks(audioEl.srcObject);
      });
    }
  };

  sync();
  const syncTimer = setInterval(sync, 1000);

  return {
    tracks: destination.stream?.getAudioTracks ? destination.stream.getAudioTracks() : [],
    sync,
    stop: () => {
      clearInterval(syncTimer);
      try { if (silentNode) silentNode.stop(); } catch {}
      try { if (typeof audioCtx.close === 'function') audioCtx.close().catch(() => {}); } catch {}
    },
  };
}

function createAntiThrottleTicker(callback, intervalMs) {
  // Web Worker não sofre throttling de 1 FPS do Chrome quando o apresentador muda de aba
  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const code = `let t = setInterval(() => postMessage(0), ${Math.max(16, intervalMs)}); onmessage = () => { clearInterval(t); close(); };`;
      const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      const worker = new Worker(blobUrl);
      worker.onmessage = () => callback();
      return () => {
        try { worker.postMessage('stop'); } catch {}
        try { worker.terminate(); } catch {}
        try { URL.revokeObjectURL(blobUrl); } catch {}
      };
    } catch {
      // Fallback para setInterval abaixo
    }
  }
  const id = setInterval(callback, intervalMs);
  return () => clearInterval(id);
}

export function createMeetingStageRecordingStream({
  stageElement,
  containerElement,
  cameraStream,
  screenStream,
  fallbackStream,
  userName,
}) {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return { stream: fallbackStream, stopComposer: () => {} };
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  if (typeof canvas.captureStream !== 'function') {
    return { stream: fallbackStream, stopComposer: () => {} };
  }

  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
  if (!ctx) {
    return { stream: fallbackStream, stopComposer: () => {} };
  }
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

  const drawFrame = () => {
    ctx.fillStyle = '#131314';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const maximizedTile = stageElement?.querySelector?.('.meet-participant-tile.is-maximized');
    if (maximizedTile) {
      drawTileContent(ctx, maximizedTile, 12, 12, canvas.width - 24, canvas.height - 24, userName, true);
      return;
    }

    const tiles = stageElement ? Array.from(stageElement.querySelectorAll('.meet-participant-tile')) : [];
    if (tiles.length === 0) {
      drawTileContent(ctx, { querySelector: () => null }, 12, 12, canvas.width - 24, canvas.height - 24, userName, false);
      return;
    }

    // Foco automático na tela compartilhada (estilo Zoom/Loom) + câmera em PiP no canto inferior direito
    const screenTile = tiles.find((t) => {
      const sv = t.querySelector?.('video.meet-tile-screenshare');
      return sv && sv.readyState >= 2 && sv.videoWidth > 0;
    });

    if (screenTile) {
      drawTileContent(ctx, screenTile, 12, 12, canvas.width - 24, canvas.height - 24, userName, true);
      const camTile = tiles.find((t) => t !== screenTile && Boolean(getTileVisualSource(t))) || tiles.find((t) => t !== screenTile);
      if (camTile) {
        const pipW = 256;
        const pipH = 144;
        const pipX = canvas.width - pipW - 24;
        const pipY = canvas.height - pipH - 24;
        drawTileContent(ctx, camTile, pipX, pipY, pipW, pipH, userName, false);
      }
      return;
    }

    // Grade determinística sem getBoundingClientRect() (evita layout thrashing a 30 FPS)
    const cols = tiles.length <= 1 ? 1 : tiles.length <= 4 ? 2 : 3;
    const rows = Math.ceil(tiles.length / cols);
    const gap = 12;
    const cellW = (canvas.width - gap * (cols + 1)) / cols;
    const cellH = (canvas.height - gap * (rows + 1)) / rows;
    tiles.forEach((tile, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = gap + col * (cellW + gap);
      const y = gap + row * (cellH + gap);
      drawTileContent(ctx, tile, x, y, cellW, cellH, userName, false);
    });
  };

  drawFrame();
  const stopTicker = createAntiThrottleTicker(drawFrame, 33); // 30 FPS contínuos sem throttling de aba
  const composedStream = canvas.captureStream(30);
  const mixer = createAudioMixer({ cameraStream, screenStream, fallbackStream, containerElement, stageElement });
  mixer.tracks.forEach((t) => composedStream.addTrack(t));

  return {
    stream: composedStream,
    stopComposer: () => {
      stopTicker();
      mixer.stop();
      composedStream.getVideoTracks().forEach((t) => t.stop());
    },
  };
}
