import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarRetentionTab from './WebinarRetentionTab';

describe('WebinarRetentionTab (Retenção, Pinos e Leads sem Clique)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('auth_token', 'tok-ret');
  });

  it('renderiza curva de retenção, permite filtrar período, adicionar pino e filtrar leads sem clique', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        period: 'all',
        total_duration: 1800,
        offer_trigger_seconds: 600,
        summary: {
          total_leads: 10,
          offer_reached_count: 6,
          offer_clicked_count: 2,
          offer_not_clicked_count: 4,
          whatsapp_clicked_count: 3,
        },
        curve_points: [
          { offset_seconds: 0, label: '00:00', count: 10, pct: 100 },
          { offset_seconds: 1800, label: '30:00', count: 4, pct: 40 },
        ],
        pins: [
          { id: 'p1', label: 'Pitch', offset_seconds: 600, formatted_offset: '10:00', reached_count: 6, retention_pct: 60, not_clicked_count: 4 },
        ],
        leads: {
          items: [
            { id: 1, name: 'Maria Clara', phone: '+55 11999990000', watch_time_seconds: 750, clicked_offer: false, clicked_support_whatsapp: true, access_count: 3 },
          ],
          total: 1,
          page: 1,
          total_pages: 1,
        },
      }),
    });
    global.fetch = fetchMock;
    const onChangePins = vi.fn();

    render(<WebinarRetentionTab webinarId={40} pins={[]} videoDurationSec={875} onChangePins={onChangePins} />);

    expect(await screen.findByTestId('retention-chart-svg-wrapper')).toBeInTheDocument();
    expect(screen.getByTestId('retention-chart-offer-marker')).toHaveTextContent('Oferta (10:00)');
    expect(screen.getByTestId('retention-total-leads')).toHaveTextContent('10');
    expect(screen.getByTestId('retention-offer-not-clicked')).toHaveTextContent('4');
    expect(screen.getByText('Maria Clara')).toBeInTheDocument();
    expect(screen.getByTestId('retention-lead-phone-1')).toHaveTextContent('+5511999990000');
    expect(screen.getByTestId('retention-lead-accesses-1')).toHaveTextContent('3 acessos');

    // Filtrar por Hoje e pelo dropdown (Não clicaram no link e Clicaram no WhatsApp)
    fireEvent.click(screen.getByTestId('retention-period-today'));
    fireEvent.change(screen.getByTestId('select-retention-lead-filter'), { target: { value: 'not_clicked' } });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('period=today&offer_filter=not_clicked'),
        expect.any(Object)
      );
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('duration_seconds=875'),
        expect.any(Object)
      );
    });

    fireEvent.change(screen.getByTestId('select-retention-lead-filter'), { target: { value: 'clicked_whatsapp' } });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('offer_filter=clicked_whatsapp'),
        expect.any(Object)
      );
    });

    fireEvent.change(screen.getByTestId('select-retention-sort-order'), { target: { value: 'asc' } });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('sort_order=asc'),
        expect.any(Object)
      );
    });

    // Exportar CSV respeitando os filtros ativos
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-csv');
    URL.revokeObjectURL = vi.fn();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      blob: async () => new Blob(['Nome,Telefone\nMaria Clara,+5511999990000'], { type: 'text/csv' }),
    });
    try {
      fireEvent.click(screen.getByTestId('btn-export-retention-csv'));
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith(
          expect.stringContaining('/retention-metrics/export?period=today&offer_filter=clicked_whatsapp&sort_order=asc&format=csv'),
          expect.any(Object)
        );
      });
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }

    // Adicionar novo pino
    fireEvent.change(screen.getByTestId('input-retention-pin-label'), { target: { value: 'Oferta Final' } });
    fireEvent.change(screen.getByTestId('input-retention-pin-min'), { target: { value: '15' } });
    fireEvent.change(screen.getByTestId('input-retention-pin-sec'), { target: { value: '30' } });
    fireEvent.click(screen.getByTestId('btn-add-retention-pin'));

    expect(onChangePins).toHaveBeenCalledWith([
      expect.objectContaining({ label: 'Oferta Final', offset_seconds: 930 }),
    ]);
  });

  it('exibe estado vazio sem pinos padrão, desabilita IA sem transcrição e gera etapas com IA quando há transcrição', async () => {
    const emptyMetricsPayload = {
      period: 'all',
      total_duration: 1200,
      summary: { total_leads: 0, offer_reached_count: 0, offer_clicked_count: 0, offer_not_clicked_count: 0, whatsapp_clicked_count: 0 },
      curve_points: [],
      pins: [],
      leads: { items: [], total: 0, page: 1, total_pages: 1 },
    };

    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => emptyMetricsPayload });
    const onChangePins = vi.fn();

    const { rerender } = render(
      <WebinarRetentionTab webinarId={40} pins={[]} videoTranscript={[]} onChangePins={onChangePins} />
    );

    expect(await screen.findByTestId('empty-retention-pins')).toBeInTheDocument();
    expect(screen.getByTestId('btn-generate-pins-ai')).toBeDisabled();
    expect(screen.getByTestId('retention-ai-no-transcript-hint')).toBeInTheDocument();

    // Com transcrição disponível, habilita o botão e gera etapas via IA
    const aiGeneratedPins = [
      { id: 'ai-pin-1-0', label: 'Abertura', offset_seconds: 0 },
      { id: 'ai-pin-2-300', label: 'Oferta', offset_seconds: 300 },
    ];
    global.fetch = vi.fn().mockImplementation((url) => {
      if (String(url).includes('/ai/generate-retention-pins')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'ok', pins: aiGeneratedPins, total: 2 }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => emptyMetricsPayload });
    });

    rerender(
      <WebinarRetentionTab
        webinarId={40}
        pins={[]}
        videoTranscript={[{ start: 0, end: 300, text: 'Apresentação e oferta.' }]}
        onChangePins={onChangePins}
      />
    );

    const btnAi = screen.getByTestId('btn-generate-pins-ai');
    expect(btnAi).not.toBeDisabled();
    fireEvent.click(btnAi);

    await waitFor(() => {
      expect(onChangePins).toHaveBeenCalledWith(aiGeneratedPins);
    });
  });
});
