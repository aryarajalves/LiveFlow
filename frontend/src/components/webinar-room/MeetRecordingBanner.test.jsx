import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import MeetRecordingBanner from './MeetRecordingBanner';
import { uploadRecordingToCloud } from './recordingUploadClient';

describe('MeetRecordingBanner e Upload Multipart com Progresso e Cronômetro', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('exibe porcentagem enviada, porcentagem faltante, parte atual, barra de progresso e cronômetro com ETA', () => {
    render(
      <MeetRecordingBanner
        slug="call-teste"
        recordedVideoUrl="blob:http://localhost/rec-1"
        recordingUploadState="uploading"
        recordingUploadProgress={{
          percent: 68,
          remainingPercent: 32,
          uploadedBytes: 142 * 1024 * 1024,
          totalBytes: 210 * 1024 * 1024,
          currentPart: 3,
          totalParts: 5,
          elapsedSeconds: 42,
          estimatedRemainingSeconds: 20,
        }}
        onDismiss={() => {}}
      />
    );

    const statusEl = screen.getByTestId('recording-b2-status');
    expect(statusEl.textContent).toContain('68% enviado');
    expect(statusEl.textContent).toContain('faltam');
    expect(statusEl.textContent).toContain('32%');
    expect(statusEl.textContent).toContain('Parte 3/5');

    const timerEl = screen.getByTestId('recording-upload-timer');
    expect(timerEl.textContent).toContain('00:42');
    expect(timerEl.textContent).toContain('~00:20 restantes');

    expect(screen.getByTestId('recording-upload-progress-bar')).toBeInTheDocument();
  });

  it('realiza upload Multipart em partes com retry automático e emite progresso real até 100%', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/recording-multipart/initiate')) {
        return {
          ok: true,
          json: async () => ({
            b2_configured: true,
            upload_id: 'up-mp-1',
            s3_key: 'hotwebinar/videos/live.webm',
            public_url: 'https://cdn.b2.example.com/live.webm',
            part_size_bytes: 5 * 1024 * 1024,
          }),
        };
      }
      if (String(url).includes('/recording-multipart/part-urls')) {
        return {
          ok: true,
          json: async () => ({
            parts: [
              { part_number: 1, upload_url: 'https://b2.example.com/p1' },
              { part_number: 2, upload_url: 'https://b2.example.com/p2' },
            ],
          }),
        };
      }
      if (String(url).includes('/recording-multipart/complete')) {
        return {
          ok: true,
          json: async () => ({
            status: 'completed',
            public_url: 'https://cdn.b2.example.com/live.webm',
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);

    // Simula blob de 6 MB (2 partes de 5 MB + 1 MB)
    const fakeBlob = new Blob([new Uint8Array(6 * 1024 * 1024)], { type: 'video/webm' });
    let part2Attempts = 0;
    const putFn = vi.fn(async (url, chunk, { onProgress }) => {
      if (url.endsWith('/p2') && part2Attempts === 0) {
        part2Attempts += 1;
        return { ok: false, status: 503, etag: '' };
      }
      onProgress?.(chunk.size);
      return { ok: true, status: 200, etag: url.endsWith('/p1') ? '"etag-1"' : '"etag-2"' };
    });

    const progressEvents = [];
    const result = await uploadRecordingToCloud({
      slug: 'call-mp',
      title: 'Live Longa',
      customTitle: 'Live Longa',
      userName: 'Aryaraj',
      blob: fakeBlob,
      durationSec: 120,
      localUrl: 'blob:local',
      multipartThresholdBytes: 5 * 1024 * 1024,
      partSizeBytes: 5 * 1024 * 1024,
      maxPartRetries: 2,
      putFn,
      onProgress: (evt) => progressEvents.push(evt),
    });

    expect(result).toBe('saved_b2');
    // Parte 1 (1x) + Parte 2 (falha 1x + retry 1x) = 3 chamadas
    expect(putFn).toHaveBeenCalledTimes(3);
    expect(progressEvents.some((e) => e.mode === 'multipart' && e.totalParts === 2)).toBe(true);
    expect(progressEvents[progressEvents.length - 1].percent).toBe(100);
    expect(progressEvents[progressEvents.length - 1].remainingPercent).toBe(0);
  });

  it('faz fallback automático para PUT único se ETag não vier no CORS e aborta multipart', async () => {
    const calledUrls = [];
    const fetchMock = vi.fn(async (url) => {
      calledUrls.push(String(url));
      if (String(url).includes('/recording-multipart/initiate')) {
        return {
          ok: true,
          json: async () => ({
            b2_configured: true,
            upload_id: 'up-no-etag',
            s3_key: 'hotwebinar/videos/live.webm',
            public_url: 'https://cdn.b2.example.com/live.webm',
            part_size_bytes: 5 * 1024 * 1024,
          }),
        };
      }
      if (String(url).includes('/recording-multipart/part-urls')) {
        return {
          ok: true,
          json: async () => ({ parts: [{ part_number: 1, upload_url: 'https://b2.example.com/p1' }, { part_number: 2, upload_url: 'https://b2.example.com/p2' }] }),
        };
      }
      if (String(url).includes('/recording-upload-url')) {
        return {
          ok: true,
          json: async () => ({
            b2_configured: true,
            upload_url: 'https://b2.example.com/single-put',
            public_url: 'https://cdn.b2.example.com/single.webm',
            s3_key: 'hotwebinar/videos/single.webm',
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const fakeBlob = new Blob([new Uint8Array(6 * 1024 * 1024)], { type: 'video/webm' });
    const putFn = vi.fn(async (url, chunk, { onProgress }) => {
      onProgress?.(chunk.size);
      // Multipart parte 1 retorna ok mas SEM etag (CORS sem ExposeHeaders)
      return { ok: true, status: 200, etag: '' };
    });

    const result = await uploadRecordingToCloud({
      slug: 'call-fallback',
      title: 'Fallback',
      userName: 'Aryaraj',
      blob: fakeBlob,
      durationSec: 60,
      localUrl: 'blob:local',
      multipartThresholdBytes: 5 * 1024 * 1024,
      partSizeBytes: 5 * 1024 * 1024,
      putFn,
    });

    expect(result).toBe('saved_b2');
    expect(calledUrls.some((u) => u.includes('/recording-multipart/abort'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('/recording-upload-url'))).toBe(true);
  });
});
