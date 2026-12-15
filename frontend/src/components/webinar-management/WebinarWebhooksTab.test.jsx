import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarWebhooksTab from './WebinarWebhooksTab';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarWebhooksTab (Webhooks de Saída Comportamentais)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('auth_token', 'tok-wh');
  });

  it('permite ativar webhook, marcar eventos, preencher URL/secret e disparar teste', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, http_status: 200, message: 'Webhook entregue com sucesso (HTTP 200).' }),
    });
    global.fetch = fetchMock;

    let currentConfig = { enabled: false, url: '', secret: '', events: [] };
    const onChange = vi.fn((next) => {
      currentConfig = next;
    });

    const { rerender } = render(
      <ToastProvider>
        <WebinarWebhooksTab
          webinarId={40}
          webinarTitle="Live de Teste"
          webinarSlug="live-teste"
          webhookConfig={currentConfig}
          onChangeWebhookConfig={onChange}
        />
      </ToastProvider>
    );

    // Ativa webhook e marca todos os 6 eventos
    fireEvent.click(screen.getByTestId('toggle-webhook-enabled'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }));

    rerender(
      <ToastProvider>
        <WebinarWebhooksTab
          webinarId={40}
          webinarTitle="Live de Teste"
          webinarSlug="live-teste"
          webhookConfig={{ enabled: true, url: 'https://hooks.zapier.com/hooks/catch/1/2', secret: 'sec-123', events: [] }}
          onChangeWebhookConfig={onChange}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByTestId('btn-webhook-toggle-all'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        events: [
          'lead_registered',
          'saw_offer',
          'clicked_offer',
          'clicked_whatsapp',
          'watched_end',
          'sent_chat_message',
        ],
      })
    );

    // Campo de secret começa readOnly (anti-autofill) e libera ao focar
    const secretInput = screen.getByTestId('input-webhook-secret');
    expect(secretInput).toHaveAttribute('readonly');
    fireEvent.focus(secretInput);
    expect(secretInput).not.toHaveAttribute('readonly');

    // Dispara teste de webhook
    fireEvent.click(screen.getByTestId('btn-test-webhook'));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/webinars/40/webhooks/test',
        expect.objectContaining({ method: 'POST' })
      );
    });
    expect(await screen.findByText('Webhook entregue com sucesso (HTTP 200).')).toBeInTheDocument();
  });
});
