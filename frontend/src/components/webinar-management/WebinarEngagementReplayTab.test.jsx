import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarEngagementReplayTab from './WebinarEngagementReplayTab';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarEngagementReplayTab (Upload de Handout)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('auth_token', 'tok-handout');
  });

  it('faz upload de PDF, preenche título e URL automaticamente e adiciona à lista de handouts', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        public_url: '/api/v1/webinars/public/handouts/abc123def456abc123def456abc123de.pdf',
        filename: 'Guia_Pratico.pdf',
        storage: 'local',
      }),
    });
    global.fetch = fetchMock;

    const onChangeConfig = vi.fn();
    render(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-handout"
          engagementConfig={{ polls: [], handouts: [], reaction_bursts: [] }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    const file = new File(['%PDF-1.4\nteste'], 'Guia_Pratico.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('file-input-handout'), { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('input-handout-url')).toHaveValue(
        '/api/v1/webinars/public/handouts/abc123def456abc123def456abc123de.pdf'
      );
    });
    expect(screen.getByTestId('input-handout-title')).toHaveValue('Guia Pratico');

    fireEvent.click(screen.getByTestId('btn-add-handout'));
    expect(onChangeConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        handouts: [
          expect.objectContaining({
            title: 'Guia Pratico',
            url: '/api/v1/webinars/public/handouts/abc123def456abc123def456abc123de.pdf',
          }),
        ],
      })
    );
  });

  it('exibe mensagem amigável de limite de tamanho quando o servidor retorna HTTP 413', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 413,
      json: async () => {
        throw new Error('non-json');
      },
    });

    render(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-handout"
          engagementConfig={{ polls: [], handouts: [], reaction_bursts: [] }}
          onChangeEngagementConfig={vi.fn()}
        />
      </ToastProvider>
    );

    const file = new File(['%PDF-1.4\ngrande'], 'Arquivo_Grande.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('file-input-handout'), { target: { files: [file] } });

    expect(await screen.findByText('Arquivo muito grande. O limite máximo é 25 MB.')).toBeInTheDocument();
  });

  it('permite ativar e configurar o redirecionamento automático pós-live', () => {
    const onChangeConfig = vi.fn();
    const { rerender } = render(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-redirect"
          engagementConfig={{ polls: [], handouts: [], reaction_bursts: [] }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('checkbox-post-redirect-enabled'));
    expect(onChangeConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        post_webinar_redirect: expect.objectContaining({ enabled: true }),
      })
    );

    rerender(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-redirect"
          engagementConfig={{
            polls: [],
            handouts: [],
            reaction_bursts: [],
            post_webinar_redirect: { enabled: true, url: '', delay_seconds: 5, message: '' },
          }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    fireEvent.change(screen.getByTestId('input-post-redirect-url'), {
      target: { value: 'https://pay.hotmart.com/checkout-final' },
    });
    expect(onChangeConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({
        post_webinar_redirect: expect.objectContaining({ url: 'https://pay.hotmart.com/checkout-final' }),
      })
    );
  });

  it('permite ativar e configurar o anúncio fixado no topo do chat', () => {
    const onChangeConfig = vi.fn();
    const { rerender } = render(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-sticky"
          engagementConfig={{ polls: [], handouts: [], reaction_bursts: [] }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('checkbox-sticky-enabled'));
    expect(onChangeConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        sticky_announcement: expect.objectContaining({ enabled: true }),
      })
    );

    rerender(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-sticky"
          engagementConfig={{
            polls: [],
            handouts: [],
            reaction_bursts: [],
            sticky_announcement: { enabled: true, text: '', cta_label: '', cta_url: '', trigger_seconds: 0 },
          }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    fireEvent.change(screen.getByTestId('input-sticky-text'), {
      target: { value: 'Link da oferta liberado!' },
    });
    expect(onChangeConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sticky_announcement: expect.objectContaining({ text: 'Link da oferta liberado!' }),
      })
    );
  });

  it('permite configurar bloqueio de reentrada e dias permitidos por sessão', () => {
    const onChangeConfig = vi.fn();
    render(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-access"
          engagementConfig={{ polls: [], handouts: [], reaction_bursts: [] }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('checkbox-block-reentry'));
    expect(onChangeConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        session_access_rules: expect.objectContaining({ block_reentry: true }),
      })
    );

    fireEvent.click(screen.getByTestId('btn-access-day-1'));
    expect(onChangeConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({
        session_access_rules: expect.objectContaining({ allowed_days: [1] }),
      })
    );
  });

  it('exibe popup durante upload, botão Abrir PDF e permite editar um material existente', async () => {
    let resolveUpload;
    global.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve;
        })
    );

    const onChangeConfig = vi.fn();
    render(
      <ToastProvider>
        <WebinarEngagementReplayTab
          webinarId={1}
          slug="live-pdf"
          engagementConfig={{
            polls: [],
            reaction_bursts: [],
            handouts: [
              { id: 'h-1', title: 'Slides Aula', url: '/api/v1/webinars/public/handouts/1234567890abcdef1234567890abcdef.pdf', offset_seconds: 60 },
            ],
          }}
          onChangeEngagementConfig={onChangeConfig}
        />
      </ToastProvider>
    );

    // Botão Abrir PDF presente com link correto
    const openLink = screen.getByTestId('btn-open-handout-h-1');
    expect(openLink).toHaveAttribute('href', '/api/v1/webinars/public/handouts/1234567890abcdef1234567890abcdef.pdf');

    // Abre edição inline e atualiza título e minutagem
    fireEvent.click(screen.getByTestId('btn-edit-handout-h-1'));
    fireEvent.change(screen.getByTestId('input-edit-handout-title-h-1'), { target: { value: 'Slides Atualizados' } });
    fireEvent.change(screen.getByTestId('input-edit-handout-min-h-1'), { target: { value: '3' } });
    fireEvent.click(screen.getByTestId('btn-save-handout-h-1'));

    expect(onChangeConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        handouts: [expect.objectContaining({ id: 'h-1', title: 'Slides Atualizados', offset_seconds: 180 })],
      })
    );

    // Durante upload, exibe popup centralizado
    const file = new File(['%PDF-1.4'], 'Novo.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('file-input-handout'), { target: { files: [file] } });
    expect(screen.getByTestId('handout-uploading-modal')).toBeInTheDocument();

    resolveUpload({ ok: true, json: async () => ({ public_url: '/api/v1/webinars/public/handouts/aaaabbbbccccddddeeeeffff11112222.pdf' }) });
    await waitFor(() => {
      expect(screen.queryByTestId('handout-uploading-modal')).not.toBeInTheDocument();
    });
  });
});
