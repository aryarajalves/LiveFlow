import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ToastProvider } from './ToastContext';
import { VideoUploadProvider, useVideoUpload } from './VideoUploadContext';

function DummyConsumer({ showChild }) {
  const { startVideoUpload } = useVideoUpload();
  return (
    <div>
      {showChild && (
        <button
          type="button"
          data-testid="start-bg-upload"
          onClick={() => startVideoUpload(new File(['abc'], 'aula-teste.mp4', { type: 'video/mp4' }), { webinarId: 42 })}
        >
          Enviar
        </button>
      )}
    </div>
  );
}

describe('VideoUploadContext (Upload Persistente em Segundo Plano)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('auth_token', 'tok-123');
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ upload_url: 'https://b2.example/put', public_url: 'https://cdn.example/aula.mp4', s3_key: 'k1' }),
    });
    global.XMLHttpRequest = vi.fn().mockImplementation(function MockXHR() {
      this.upload = {};
      this.open = vi.fn();
      this.setRequestHeader = vi.fn();
      this.send = vi.fn();
      this.abort = vi.fn();
    });
  });

  it('mantém o widget de upload em segundo plano ativo mesmo após desmontar o componente filho', async () => {
    const { rerender } = render(
      <ToastProvider>
        <VideoUploadProvider>
          <DummyConsumer showChild={true} />
        </VideoUploadProvider>
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('start-bg-upload'));
    await waitFor(() => {
      expect(screen.getByTestId('upload-background-widget')).toBeInTheDocument();
    });

    // Simula fechamento/desmontagem do WebinarModal após clicar em Atualizar Webinar
    rerender(
      <ToastProvider>
        <VideoUploadProvider>
          <DummyConsumer showChild={false} />
        </VideoUploadProvider>
      </ToastProvider>
    );

    expect(screen.getByTestId('upload-background-widget')).toBeInTheDocument();
    expect(screen.getByText(/aula-teste\.mp4/i)).toBeInTheDocument();
  });

  it('usa upload multipart paralelo para arquivos maiores que 8 MB', async () => {
    const fetchSpy = vi.fn(async (url) => {
      if (String(url).includes('/multipart-upload/initiate')) {
        return {
          ok: true,
          json: async () => ({
            upload_id: 'up-mp-1',
            s3_key: 'videos/grande.mp4',
            public_url: 'https://cdn.example/grande.mp4',
            part_urls: [
              { part_number: 1, upload_url: 'https://b2.example/p1' },
              { part_number: 2, upload_url: 'https://b2.example/p2' },
              { part_number: 3, upload_url: 'https://b2.example/p3' },
            ],
          }),
        };
      }
      if (String(url).includes('/multipart-upload/complete')) {
        return {
          ok: true,
          json: async () => ({ status: 'ok', public_url: 'https://cdn.example/grande.mp4', s3_key: 'videos/grande.mp4' }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });
    global.fetch = fetchSpy;

    global.XMLHttpRequest = vi.fn().mockImplementation(function MockMPXHR() {
      this.upload = {};
      this.status = 200;
      this.open = vi.fn();
      this.setRequestHeader = vi.fn();
      this.getResponseHeader = vi.fn().mockReturnValue('"etag-part"');
      this.abort = vi.fn();
      this.send = vi.fn(() => {
        setTimeout(() => { if (this.onload) this.onload(); }, 5);
      });
    });

    function LargeFileTrigger() {
      const { startVideoUpload } = useVideoUpload();
      const bigFile = new File([new Uint8Array(11 * 1024 * 1024)], 'grande.mp4', { type: 'video/mp4' });
      return (
        <button type="button" data-testid="start-mp-upload" onClick={() => startVideoUpload(bigFile, {})}>
          Enviar Grande
        </button>
      );
    }

    render(
      <ToastProvider>
        <VideoUploadProvider>
          <LargeFileTrigger />
        </VideoUploadProvider>
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('start-mp-upload'));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/webinars/multipart-upload/complete',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });
});
