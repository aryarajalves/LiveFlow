import React, { useEffect, useRef, useState } from 'react';

let mediapipeScriptPromise = null;

function keepLargestMaskComponent(data, w, h) {
  const total = w * h;
  const visited = new Uint8Array(total);
  let bestComponent = null;
  const stack = new Int32Array(total);

  for (let idx = 0; idx < total; idx += 1) {
    if (visited[idx] || data[idx * 4 + 3] < 40) continue;
    let sp = 0;
    stack[sp++] = idx;
    visited[idx] = 1;
    const comp = [];

    while (sp > 0) {
      const cur = stack[--sp];
      comp.push(cur);
      const x = cur % w;
      const y = (cur - x) / w;

      if (x > 0) { const n = cur - 1; if (!visited[n] && data[n * 4 + 3] >= 40) { visited[n] = 1; stack[sp++] = n; } }
      if (x + 1 < w) { const n = cur + 1; if (!visited[n] && data[n * 4 + 3] >= 40) { visited[n] = 1; stack[sp++] = n; } }
      if (y > 0) { const n = cur - w; if (!visited[n] && data[n * 4 + 3] >= 40) { visited[n] = 1; stack[sp++] = n; } }
      if (y + 1 < h) { const n = cur + w; if (!visited[n] && data[n * 4 + 3] >= 40) { visited[n] = 1; stack[sp++] = n; } }
    }

    if (!bestComponent || comp.length > bestComponent.length) {
      bestComponent = comp;
    }
  }

  if (!bestComponent) return;
  const keep = new Uint8Array(total);
  for (let i = 0; i < bestComponent.length; i += 1) {
    keep[bestComponent[i]] = 1;
  }
  for (let i = 0; i < total; i += 1) {
    if (!keep[i]) data[i * 4 + 3] = 0;
  }
}

function ensureSelfieSegmentationLoaded() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.SelfieSegmentation) return Promise.resolve(window.SelfieSegmentation);
  if (mediapipeScriptPromise) return mediapipeScriptPromise;

  mediapipeScriptPromise = new Promise((resolve) => {
    try {
      const script = document.createElement('script');
      script.src = '/mediapipe/selfie_segmentation.js';
      script.async = true;
      script.onload = () => resolve(window.SelfieSegmentation || null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    } catch {
      resolve(null);
    }
  });
  return mediapipeScriptPromise;
}

/**
 * Renderiza o vídeo da câmera com segmentação real de pessoa em tempo real (MediaPipe Selfie Segmentation).
 * Mantém a pessoa (rosto, cabelo e corpo) 100% nítida em qualquer posição do quadro e desfoca apenas o fundo.
 */
export default function MeetBackgroundBlurVideo({
  stream,
  blurEnabled = false,
  muted = true,
  className = '',
  testId = 'meet-webcam-feed',
  videoRefCallback,
  onProcessedStream,
}) {
  const internalVideoRef = useRef(null);
  const canvasRef = useRef(null);
  const maskCanvasRef = useRef(null);
  const bgBlurCanvasRef = useRef(null);
  const canvasActiveRef = useRef(false);
  const processedStreamRef = useRef(null);
  const [canvasActive, setCanvasActive] = useState(false);

  // Vincula o MediaStream ao elemento <video> base
  useEffect(() => {
    const videoEl = internalVideoRef.current;
    if (!videoEl) return;
    if (stream && videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
      try { videoEl.play?.()?.catch?.(() => {}); } catch {}
    }
    if (videoRefCallback) {
      videoRefCallback(videoEl);
    }
  }, [stream, videoRefCallback]);

  // Pipeline de segmentação real de pessoa via MediaPipe SelfieSegmentation
  useEffect(() => {
    if (!blurEnabled || !stream) {
      canvasActiveRef.current = false;
      setCanvasActive(false);
      if (processedStreamRef.current) {
        processedStreamRef.current.getTracks().forEach((t) => t.stop());
        processedStreamRef.current = null;
      }
      if (onProcessedStream) onProcessedStream(null);
      return undefined;
    }

    let isCancelled = false;
    let rafId = null;
    let segmenter = null;
    let isProcessingFrame = false;
    let lastProcessedAt = 0;
    const FRAME_INTERVAL_MS = 55; // ~18 FPS para evitar travamentos na thread principal

    const startSegmentation = async () => {
      const SelfieSegmentationClass = await ensureSelfieSegmentationLoaded();
      if (isCancelled || !SelfieSegmentationClass) return;

      try {
        segmenter = new SelfieSegmentationClass({
          locateFile: (file) => `/mediapipe/${file}`,
        });
        segmenter.setOptions({
          modelSelection: 1, // Modelo Landscape otimizado para webcam (mais rápido e menos falsos positivos nos cantos)
          selfieMode: false,
        });

        segmenter.onResults((results) => {
          if (isCancelled || !canvasRef.current || !results.segmentationMask || !results.image) return;
          const canvas = canvasRef.current;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const videoEl = internalVideoRef.current;
          const w = videoEl?.videoWidth || results.image.width || 640;
          const h = videoEl?.videoHeight || results.image.height || 480;
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;

          // Processa máscara em baixa resolução (160x120) usando canal R como confiança da pessoa
          const mw = 160;
          const mh = 120;
          if (!maskCanvasRef.current && typeof document !== 'undefined') {
            maskCanvasRef.current = document.createElement('canvas');
          }
          const maskCanvas = maskCanvasRef.current;
          let maskSource = results.segmentationMask;

          if (maskCanvas) {
            if (maskCanvas.width !== mw) maskCanvas.width = mw;
            if (maskCanvas.height !== mh) maskCanvas.height = mh;
            const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
            if (mctx) {
              mctx.clearRect(0, 0, mw, mh);
              mctx.drawImage(results.segmentationMask, 0, 0, mw, mh);
              try {
                const imgData = mctx.getImageData(0, 0, mw, mh);
                const d = imgData.data;
                let opaqueAlphaCount = 0;
                for (let i = 3; i < d.length; i += 16) {
                  if (d[i] > 240) opaqueAlphaCount += 1;
                }
                const useRedChannel = opaqueAlphaCount > (d.length / 16) * 0.85;
                for (let i = 0; i < d.length; i += 4) {
                  const score = useRedChannel ? d[i] : Math.min(d[i], d[i + 3]);
                  if (score < 190) {
                    d[i + 3] = 0;
                  } else if (score < 235) {
                    d[i + 3] = Math.round(((score - 190) / 45) * 255);
                  } else {
                    d[i + 3] = 255;
                  }
                }
                keepLargestMaskComponent(d, mw, mh);
                mctx.putImageData(imgData, 0, 0);
                maskSource = maskCanvas;
              } catch {
                // Fallback em JSDOM sem getImageData
              }
            }
          }

          // Pré-borra o fundo em canvas reduzido (160px) com blur forte (~56px equivalente ao esticar)
          let bgSource = results.image;
          if (typeof document !== 'undefined') {
            if (!bgBlurCanvasRef.current) bgBlurCanvasRef.current = document.createElement('canvas');
            const bgCanvas = bgBlurCanvasRef.current;
            const bw = 160;
            const bh = Math.max(90, Math.round((h / Math.max(1, w)) * bw));
            if (bgCanvas.width !== bw) bgCanvas.width = bw;
            if (bgCanvas.height !== bh) bgCanvas.height = bh;
            const bctx = bgCanvas.getContext('2d');
            if (bctx) {
              bctx.save();
              bctx.clearRect(0, 0, bw, bh);
              bctx.filter = 'blur(14px)';
              bctx.drawImage(results.image, 0, 0, bw, bh);
              bctx.restore();
              bgSource = bgCanvas;
            }
          }

          ctx.save();
          ctx.clearRect(0, 0, w, h);

          // 1. Desenha a máscara com borda suavizada
          ctx.filter = 'blur(3px)';
          ctx.drawImage(maskSource, 0, 0, w, h);

          // 2. Mantém nítida APENAS a pessoa (source-in)
          ctx.globalCompositeOperation = 'source-in';
          ctx.filter = 'none';
          ctx.drawImage(results.image, 0, 0, w, h);

          // 3. Desenha o fundo fortemente borrado ATRÁS da pessoa (destination-over)
          ctx.globalCompositeOperation = 'destination-over';
          ctx.filter = 'none';
          ctx.drawImage(bgSource, 0, 0, w, h);

          ctx.restore();

          if (!canvasActiveRef.current) {
            canvasActiveRef.current = true;
            setCanvasActive(true);
            if (onProcessedStream && typeof canvas.captureStream === 'function') {
              try {
                const cStream = canvas.captureStream(18);
                processedStreamRef.current = cStream;
                onProcessedStream(cStream);
              } catch {}
            }
          }
        });

        const processLoop = async () => {
          if (isCancelled) return;
          const now = performance.now();
          const videoEl = internalVideoRef.current;
          if (
            now - lastProcessedAt >= FRAME_INTERVAL_MS &&
            videoEl &&
            videoEl.readyState >= 2 &&
            videoEl.videoWidth > 0 &&
            !isProcessingFrame
          ) {
            isProcessingFrame = true;
            lastProcessedAt = now;
            try {
              await segmenter.send({ image: videoEl });
            } catch {
              // Ignora frame descartado durante transição de câmera
            } finally {
              isProcessingFrame = false;
            }
          }
          if (!isCancelled) {
            rafId = requestAnimationFrame(processLoop);
          }
        };

        rafId = requestAnimationFrame(processLoop);
      } catch {
        canvasActiveRef.current = false;
        setCanvasActive(false);
      }
    };

    startSegmentation();

    return () => {
      isCancelled = true;
      canvasActiveRef.current = false;
      setCanvasActive(false);
      if (processedStreamRef.current) {
        processedStreamRef.current.getTracks().forEach((t) => t.stop());
        processedStreamRef.current = null;
      }
      if (onProcessedStream) onProcessedStream(null);
      if (rafId) cancelAnimationFrame(rafId);
      if (segmenter && segmenter.close) {
        try {
          segmenter.close();
        } catch {}
      }
    };
  }, [blurEnabled, stream, onProcessedStream]);

  return (
    <div className="meet-ai-blur-stage" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <video
        ref={(el) => {
          internalVideoRef.current = el;
          if (el && stream && el.srcObject !== stream) {
            el.srcObject = stream;
            try { el.play?.()?.catch?.(() => {}); } catch {}
          }
          if (videoRefCallback) videoRefCallback(el);
        }}
        autoPlay
        playsInline
        muted={muted}
        className={className}
        data-testid={testId}
        style={blurEnabled && canvasActive ? { opacity: 0, position: 'absolute', inset: 0, pointerEvents: 'none' } : undefined}
      />
      {blurEnabled && (
        <canvas
          ref={canvasRef}
          className={className}
          data-testid={`${testId}-blur-canvas`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)',
            opacity: canvasActive ? 1 : 0,
            transition: 'opacity 0.18s ease',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}
