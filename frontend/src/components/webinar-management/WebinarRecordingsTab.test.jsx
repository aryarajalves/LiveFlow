import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import WebinarRecordingsTab from './WebinarRecordingsTab';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarRecordingsTab - Duração, Renomeação, Exclusão e Paginação', () => {
  const sampleRecordings = [
    {
      id: 'rec-1',
      title: 'Aula 01',
      duration_seconds: 95,
      storage: 'backblaze_b2',
      s3_key: 'hotwebinar/videos/aula01.webm',
      video_url: 'https://cdn/1.webm',
      created_at: '2026-11-24T15:00:00Z',
    },
    {
      id: 'rec-2',
      title: 'Aula 02',
      duration_seconds: 0,
      storage: 'backblaze_b2',
      s3_key: 'hotwebinar/videos/aula02.webm',
      video_url: 'https://cdn/2.webm',
      created_at: '2026-11-24T16:00:00Z',
    },
    {
      id: 'rec-3',
      title: 'Aula 03',
      duration_seconds: 120,
      storage: 'backblaze_b2',
      s3_key: 'hotwebinar/videos/aula03.webm',
      video_url: 'https://cdn/3.webm',
      created_at: '2026-11-24T17:00:00Z',
    },
  ];

  let fetchSpy;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'jwt-123');
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opts) => {
      if (opts?.method === 'PATCH') {
        const body = JSON.parse(opts.body);
        return { ok: true, json: async () => ({ id: 'rec-1', title: body.title }) };
      }
      if (opts?.method === 'DELETE') {
        return { ok: true, json: async () => ({ status: 'ok', deleted_id: 'rec-1', b2_deleted: true }) };
      }
      return { ok: true, json: async () => sampleRecordings };
    });
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('deve exibir duração, permitir renomear gravação e paginar resultados', async () => {
    render(
      <ToastProvider>
        <WebinarRecordingsTab webinarId={10} webinarSlug="sala-gravacoes" pageSize={1} />
      </ToastProvider>
    );

    expect(await screen.findByText('Aula 01')).toBeInTheDocument();
    expect(screen.getByTestId('recording-duration-rec-1')).toHaveTextContent('01:35');
    expect(screen.queryByText('Aula 02')).not.toBeInTheDocument();

    // Renomeia Aula 01
    fireEvent.click(screen.getByTestId('btn-rename-recording-rec-1'));
    fireEvent.change(screen.getByTestId('input-rename-recording-rec-1'), { target: { value: 'Mentoria Renomeada' } });
    fireEvent.click(screen.getByTestId('btn-save-rename-rec-1'));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/webinars/10/recordings/rec-1',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(screen.getByText('Mentoria Renomeada')).toBeInTheDocument();
    });

    // Paginação (1 por página -> 3 páginas)
    expect(screen.getByTestId('recordings-page-indicator')).toHaveTextContent('Página 1 de 3');
    fireEvent.click(screen.getByTestId('btn-recordings-next-page'));
    expect(screen.getByTestId('recordings-page-indicator')).toHaveTextContent('Página 2 de 3');
    expect(screen.getByText('Aula 02')).toBeInTheDocument();

    // Simula loadedmetadata preenchendo duração quando duration_seconds veio 0
    const vid2 = screen.getByTestId('video-player-rec-2');
    Object.defineProperty(vid2, 'duration', { value: 42, configurable: true });
    fireEvent.loadedMetadata(vid2);
    expect(screen.getByTestId('recording-duration-rec-2')).toHaveTextContent('00:42');

    fireEvent.click(screen.getByTestId('btn-recordings-next-page'));
    expect(screen.getByTestId('recordings-page-indicator')).toHaveTextContent('Página 3 de 3');
    expect(screen.getByText('Aula 03')).toBeInTheDocument();
  });

  it('deve exibir 20 gravações por página por padrão e manter a barra de paginação visível', async () => {
    const manyRecordings = Array.from({ length: 25 }, (_, i) => ({
      id: `rec-m-${i + 1}`,
      title: `Gravação ${i + 1}`,
      duration_seconds: 30,
      storage: 'backblaze_b2',
      video_url: `https://cdn/${i + 1}.webm`,
      created_at: '2026-11-24T15:00:00Z',
    }));

    fetchSpy.mockResolvedValueOnce({ ok: true, json: async () => manyRecordings });

    render(
      <ToastProvider>
        <WebinarRecordingsTab webinarId={10} webinarSlug="sala-gravacoes" />
      </ToastProvider>
    );

    expect(await screen.findByText('Gravação 1')).toBeInTheDocument();
    expect(screen.getByText('Gravação 20')).toBeInTheDocument();
    expect(screen.queryByText('Gravação 21')).not.toBeInTheDocument();
    expect(screen.getByTestId('recordings-pagination-summary')).toHaveTextContent('Mostrando 1–20 de 25 gravações');
    expect(screen.getByTestId('recordings-page-indicator')).toHaveTextContent('Página 1 de 2');

    fireEvent.click(screen.getByTestId('btn-recordings-next-page'));
    expect(screen.getByTestId('recordings-page-indicator')).toHaveTextContent('Página 2 de 2');
    expect(screen.getByTestId('recordings-pagination-summary')).toHaveTextContent('Mostrando 21–25 de 25 gravações');
    expect(screen.getByText('Gravação 21')).toBeInTheDocument();
    expect(screen.getByText('Gravação 25')).toBeInTheDocument();
  });

  it('deve abrir popup de confirmação sem fechar ao clicar fora e excluir gravação do sistema e Backblaze B2', async () => {
    render(
      <ToastProvider>
        <WebinarRecordingsTab webinarId={10} webinarSlug="sala-gravacoes" />
      </ToastProvider>
    );

    expect(await screen.findByText('Aula 01')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('btn-delete-recording-rec-1'));

    expect(screen.getByTestId('delete-recording-modal')).toBeInTheDocument();
    // Clicar no backdrop não deve fechar o popup
    fireEvent.click(screen.getByTestId('delete-recording-backdrop'));
    expect(screen.getByTestId('delete-recording-modal')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-confirm-delete-recording'));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/webinars/10/recordings/rec-1',
        expect.objectContaining({ method: 'DELETE' })
      );
      expect(screen.queryByText('Aula 01')).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('delete-recording-modal')).not.toBeInTheDocument();
    expect(screen.getByText('Aula 02')).toBeInTheDocument();
  });

  it('deve exibir aviso de envio em andamento e inserir nova gravação automaticamente via WebSocket sem F5', async () => {
    const instances = [];
    class MockWebSocket {
      static OPEN = 1;
      constructor(url) {
        this.url = url;
        this.readyState = 1;
        this.send = vi.fn();
        this.close = vi.fn();
        instances.push(this);
      }
    }
    const originalWs = global.WebSocket;
    global.WebSocket = MockWebSocket;
    localStorage.setItem('auth_token', 'jwt-teste');

    try {
      render(
        <ToastProvider>
          <WebinarRecordingsTab webinarId={10} webinarSlug="sala-gravacoes" />
        </ToastProvider>
      );

      expect(await screen.findByText('Aula 01')).toBeInTheDocument();
      expect(instances.length).toBe(1);
      expect(instances[0].url).toContain('/api/v1/webinars/10/recordings/ws?token=jwt-teste');

      // Simula conexão aberta e aviso de envio em andamento
      instances[0].onopen?.();
      expect(await screen.findByTestId('recordings-ws-status')).toHaveTextContent('Tempo real conectado');

      instances[0].onmessage?.({
        data: JSON.stringify({
          type: 'recording_uploading',
          recording_id: 'rec-ws-99',
          title: 'Gravação Ao Vivo WS',
          recorded_by: 'Aryaraj',
        }),
      });
      expect(await screen.findByTestId('recordings-realtime-uploading')).toHaveTextContent('Gravação Ao Vivo WS');

      // Simula chegada da gravação finalizada via WebSocket
      instances[0].onmessage?.({
        data: JSON.stringify({
          type: 'recording_saved',
          recording: {
            id: 'rec-ws-99',
            title: 'Gravação Ao Vivo WS',
            duration_seconds: 95,
            storage: 'backblaze_b2',
            video_url: 'https://cdn.b2/rec-ws-99.webm',
            created_at: '2026-12-15T18:00:00Z',
          },
        }),
      });

      expect(await screen.findByText('Gravação Ao Vivo WS')).toBeInTheDocument();
      expect(screen.queryByTestId('recordings-realtime-uploading')).not.toBeInTheDocument();
    } finally {
      global.WebSocket = originalWs;
    }
  });
});
