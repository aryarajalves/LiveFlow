import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarAttendeesTab from './WebinarAttendeesTab';

describe('WebinarAttendeesTab (Aba de Inscritos / Leads Coletados)', () => {
  const mockAttendees = [
    {
      id: 1,
      name: 'João Silva',
      phone: '+55 (11) 98765-4321',
      email: 'joao@email.com',
      utm_source: 'instagram',
      created_at: '2026-11-11T14:30:00Z',
    },
    {
      id: 2,
      name: 'Maria Fernandes',
      phone: '+351 912345678',
      email: 'maria@portugal.pt',
      utm_source: null,
      created_at: '2026-11-11T14:35:00Z',
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'test-token');
    vi.restoreAllMocks();
  });

  it('deve exibir mensagem de estado vazio quando não houver inscritos', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" />);

    expect(await screen.findByTestId('attendees-empty-state')).toBeInTheDocument();
    expect(screen.getByText(/Nenhum lead inscrito no momento/i)).toBeInTheDocument();
    expect(screen.getByText(/Total de Inscritos:/i)).toHaveTextContent('0');
  });

  it('deve carregar e renderizar os dados dos inscritos da API', async () => {
    localStorage.setItem('auth_token', 'test-token');
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockAttendees,
    });

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" />);

    expect(await screen.findByTestId('attendees-table')).toBeInTheDocument();
    expect(screen.getByText('João Silva')).toBeInTheDocument();
    expect(screen.getByText('+55(11)98765-4321')).toBeInTheDocument();
    expect(screen.getByText('joao@email.com')).toBeInTheDocument();
    expect(screen.getByText('Maria Fernandes')).toBeInTheDocument();
    expect(screen.getByText('+351912345678')).toBeInTheDocument();
    expect(screen.getByText('Total de Inscritos:')).toHaveTextContent('2');
    // 2026-11-11T14:30:00Z em Horário de Brasília (UTC-3) = 11/11/2026, 11:30
    expect(screen.getByText(/11\/11\/2026.*11:30/)).toBeInTheDocument();
  });

  it('deve converter timestamp UTC sem sufixo Z (vindo do banco) para o horário de Brasília (UTC-3)', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 99,
          name: 'Natsu',
          phone: '+55 8588146141',
          email: 'natsu@teste.com',
          utm_source: 'Direto',
          created_at: '2026-11-24T16:40:00',
        },
      ],
    });

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" />);
    expect(await screen.findByText('Natsu')).toBeInTheDocument();
    expect(screen.getByText(/24\/11\/2026.*13:40/)).toBeInTheDocument();
  });

  it('deve filtrar os inscritos via campo de busca', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockAttendees,
    });

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" />);

    expect(await screen.findByText('João Silva')).toBeInTheDocument();
    expect(screen.getByText('Maria Fernandes')).toBeInTheDocument();

    const searchInput = screen.getByTestId('input-search-attendees');
    fireEvent.change(searchInput, { target: { value: 'portugal' } });

    expect(await screen.findByText('Maria Fernandes')).toBeInTheDocument();
    expect(screen.queryByText('João Silva')).not.toBeInTheDocument();
  });

  it('deve carregar dados do cache local caso a API esteja indisponível', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));
    localStorage.setItem(
      'hotwebinar_attendees_teste-live',
      JSON.stringify([
        {
          id: 'lead-offline-1',
          name: 'Lead Local',
          phone: '+55 (21) 99999-0000',
          email: 'offline@teste.com',
          created_at: new Date().toISOString(),
        },
      ])
    );

    render(<WebinarAttendeesTab webinarId="offline" webinarSlug="teste-live" />);

    expect(await screen.findByText('Lead Local')).toBeInTheDocument();
    expect(screen.getByText('+55(21)99999-0000')).toBeInTheDocument();
    expect(screen.getByText('offline@teste.com')).toBeInTheDocument();
  });

  it('deve permitir exportar a lista de leads em CSV', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockAttendees,
    });

    const createObjectURLMock = vi.fn().mockReturnValue('blob:mock-url');
    global.URL.createObjectURL = createObjectURLMock;

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" />);

    expect(await screen.findByText('João Silva')).toBeInTheDocument();
    const exportBtn = screen.getByTestId('btn-export-csv');
    expect(exportBtn).toBeEnabled();

    fireEvent.click(exportBtn);
    expect(createObjectURLMock).toHaveBeenCalledTimes(1);
  });

  it('deve paginar a lista de inscritos (5 por página) e permitir navegar entre páginas', async () => {
    const manyLeads = Array.from({ length: 7 }, (_, i) => ({
      id: i + 1,
      name: `Lead ${i + 1}`,
      phone: `+55 85 99999-000${i + 1}`,
      email: `lead${i + 1}@teste.com`,
      utm_source: 'Direto',
      created_at: '2026-11-11T14:30:00Z',
    }));

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => manyLeads,
    });

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" pageSize={5} />);

    expect(await screen.findByText('Lead 1')).toBeInTheDocument();
    expect(screen.getByText('Lead 5')).toBeInTheDocument();
    expect(screen.queryByText('Lead 6')).not.toBeInTheDocument();

    expect(screen.getByTestId('attendees-page-indicator')).toHaveTextContent('Página 1 de 2');
    expect(screen.getByTestId('btn-attendees-prev-page')).toBeDisabled();

    fireEvent.click(screen.getByTestId('btn-attendees-next-page'));
    expect(await screen.findByText('Lead 6')).toBeInTheDocument();
    expect(screen.getByTestId('attendees-page-indicator')).toHaveTextContent('Página 2 de 2');
    expect(screen.getByText('Lead 7')).toBeInTheDocument();
    expect(screen.queryByText('Lead 1')).not.toBeInTheDocument();
  });

  it('exibe apenas o último acesso na tabela e abre popup centralizado ao clicar em Ver mais', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          {
            id: 10,
            name: 'ARYARAJ ALVES',
            phone: '+55 85988146141',
            email: 'aryarajunity@gmail.com',
            utm_source: 'Direto',
            created_at: '2026-12-14T14:06:00Z',
            access_count: 5,
            access_history: [
              '2026-12-14T14:06:00Z',
              '2026-12-14T12:53:00Z',
              '2026-12-14T12:52:00Z',
              '2026-12-14T12:21:00Z',
              '2026-12-14T12:09:00Z',
            ],
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
        total_pages: 1,
      }),
    });

    render(<WebinarAttendeesTab webinarId={1} webinarSlug="teste-live" />);

    expect(await screen.findByTestId('attendee-access-count-0')).toHaveTextContent('5 acessos');
    expect(screen.getByTestId('attendee-last-access-0')).toHaveTextContent(/14\/12\/2026.*11:06/);
    // Apenas o último acesso aparece na tabela; acessos anteriores ficam no popup
    expect(screen.queryByText(/14\/12\/2026.*09:53/)).not.toBeInTheDocument();
    expect(screen.queryByText(/14\/12\/2026.*09:09/)).not.toBeInTheDocument();

    const verMaisBtn = screen.getByTestId('btn-toggle-history-0');
    expect(verMaisBtn).toHaveTextContent('Ver mais');
    fireEvent.click(verMaisBtn);

    expect(await screen.findByTestId('attendee-history-modal')).toBeInTheDocument();
    expect(screen.getByTestId('attendee-history-item-0')).toHaveTextContent(/14\/12\/2026.*11:06/);
    expect(screen.getByTestId('attendee-history-item-4')).toHaveTextContent(/14\/12\/2026.*09:09/);

    // Não fecha ao clicar fora (backdrop)
    fireEvent.click(screen.getByTestId('attendee-history-modal-backdrop'));
    expect(screen.getByTestId('attendee-history-modal')).toBeInTheDocument();

    // Fecha pelo botão explícito Fechar
    fireEvent.click(screen.getByTestId('btn-close-attendee-history'));
    expect(screen.queryByTestId('attendee-history-modal')).not.toBeInTheDocument();
  });
});
