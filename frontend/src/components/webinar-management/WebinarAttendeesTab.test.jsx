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
    expect(screen.getByText('+55 (11) 98765-4321')).toBeInTheDocument();
    expect(screen.getByText('joao@email.com')).toBeInTheDocument();
    expect(screen.getByText('Maria Fernandes')).toBeInTheDocument();
    expect(screen.getByText('+351 912345678')).toBeInTheDocument();
    expect(screen.getByText('Total de Inscritos:')).toHaveTextContent('2');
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

    expect(screen.queryByText('João Silva')).not.toBeInTheDocument();
    expect(screen.getByText('Maria Fernandes')).toBeInTheDocument();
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
    expect(screen.getByText('+55 (21) 99999-0000')).toBeInTheDocument();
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
});
