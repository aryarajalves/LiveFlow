import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WebinarModal from './WebinarModal';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarModal Component', () => {
  const mockWebinar = {
    id: 1,
    title: 'Webinar de Teste',
    slug: 'teste-live',
    scheduleType: 'just_in_time',
    videoUrl: 'https://cdn.plyr.io/static/demo/View_From_A_Blue_Moon_Trailer-576p.mp4',
    durationMinutes: 45,
    baseViewers: 300,
    status: 'active',
  };

  it('deve alternar entre todas as abas, incluindo a aba de Inscritos / Leads', () => {
    const handleClose = vi.fn();
    const handleSave = vi.fn();

    render(
      <WebinarModal
        isOpen={true}
        initialData={mockWebinar}
        onClose={handleClose}
        onSave={handleSave}
      />
    );

    // Começa na aba Geral
    expect(screen.getByTestId('pane-general')).toBeInTheDocument();

    // Navega para aba Página de Inscrição
    fireEvent.click(screen.getByTestId('tab-landing-settings'));
    expect(screen.getByTestId('pane-landing')).toBeInTheDocument();

    // Navega para aba Roteiro do Chat
    fireEvent.click(screen.getByTestId('tab-chat-settings'));
    expect(screen.getByTestId('pane-chat')).toBeInTheDocument();

    // Navega para aba Oferta & Pitch
    fireEvent.click(screen.getByTestId('tab-offer-settings'));
    expect(screen.getByTestId('pane-offer')).toBeInTheDocument();

    // Navega para a nova aba Inscritos / Leads
    fireEvent.click(screen.getByTestId('tab-attendees-settings'));
    expect(screen.getByTestId('pane-attendees')).toBeInTheDocument();
  });

  it('deve alternar para Reunião ao Vivo (LiveFlow Meet) e exibir a caixa informativa da sala automática', () => {
    const handleClose = vi.fn();
    const handleSave = vi.fn();

    render(
      <WebinarModal
        isOpen={true}
        initialData={mockWebinar}
        onClose={handleClose}
        onSave={handleSave}
      />
    );

    const typeSelect = screen.getByTestId('select-transmission-type');
    expect(typeSelect).toHaveValue('recorded');
    expect(screen.getByTestId('input-webinar-videourl')).toBeInTheDocument();

    // Muda para LiveFlow Meet
    fireEvent.change(typeSelect, { target: { value: 'live_meeting' } });

    expect(screen.getByTestId('auto-meet-info-box')).toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-videourl')).not.toBeInTheDocument();
    expect(screen.getByText(/Sala de Reunião Criada Automaticamente/i)).toBeInTheDocument();

    // Em reunião ao vivo, as abas de Roteiro do Chat e Oferta & Pitch são desativadas/ocultadas
    expect(screen.queryByTestId('tab-chat-settings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tab-offer-settings')).not.toBeInTheDocument();
    expect(screen.getByTestId('tab-general-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-landing-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-attendees-settings')).toBeInTheDocument();

    // Em reunião ao vivo, Duração Total e Audiência Inicial não são exibidos
    expect(screen.queryByTestId('input-webinar-duration')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-viewers')).not.toBeInTheDocument();
    expect(screen.getByTestId('select-webinar-status')).toBeInTheDocument();
  });

  it('ao inicializar com Reunião ao Vivo, não deve renderizar abas de chat e oferta nem duração/audiência', () => {
    const handleClose = vi.fn();
    const handleSave = vi.fn();

    render(
      <ToastProvider>
        <WebinarModal
          isOpen={true}
          initialData={{ ...mockWebinar, transmissionType: 'live_meeting' }}
          onClose={handleClose}
          onSave={handleSave}
        />
      </ToastProvider>
    );

    expect(screen.queryByTestId('tab-chat-settings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tab-offer-settings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-duration')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-webinar-viewers')).not.toBeInTheDocument();
    expect(screen.getByTestId('select-webinar-status')).toBeInTheDocument();
    expect(screen.getByTestId('tab-general-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-landing-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-attendees-settings')).toBeInTheDocument();
    expect(screen.getByTestId('tab-recordings-settings')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tab-recordings-settings'));
    expect(screen.getByTestId('pane-recordings')).toBeInTheDocument();
  });
});
