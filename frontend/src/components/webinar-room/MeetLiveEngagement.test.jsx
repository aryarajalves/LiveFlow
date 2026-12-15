import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetLiveEngagementModal from './MeetLiveEngagementModal';
import MeetLiveEngagementOverlay from './MeetLiveEngagementOverlay';
import WebinarEngagementReplayTab from '../webinar-management/WebinarEngagementReplayTab';

describe('Engajamento ao Vivo no LiveFlow Meet (Enquetes, Materiais, Anúncio Fixado e sem Chuva de Palmas)', () => {
  const sampleConfig = {
    polls: [
      {
        id: 'poll-live-1',
        question: 'Vocês querem o bônus extra?',
        options: [
          { id: 'o1', label: 'Sim!', votes: 0 },
          { id: 'o2', label: 'Com certeza!', votes: 0 },
        ],
      },
    ],
    handouts: [
      { id: 'h-start', title: 'Guia Inicial PDF', url: 'https://cdn.b2/guia.pdf', release_on_start: true },
      { id: 'h-manual', title: 'Planilha Bônus', url: 'https://cdn.b2/planilha.xlsx', release_on_start: false },
    ],
    sticky_announcement: { enabled: true, text: 'Link especial liberado!', cta_label: 'Acessar', cta_url: 'https://exemplo.com' },
  };

  it('oculta Chuva de Palmas programada no modo Reunião ao Vivo e exibe checkbox de liberar material desde o início', () => {
    render(
      <WebinarEngagementReplayTab
        isMeeting={true}
        slug="call-teste"
        engagementConfig={sampleConfig}
        onChangeEngagementConfig={vi.fn()}
      />
    );
    expect(screen.getByTestId('checkbox-handout-release-on-start')).toBeInTheDocument();
    expect(screen.queryByText(/Chuva de Palmas/i)).not.toBeInTheDocument();
  });

  it('permite ao Admin lançar enquete, liberar material sob demanda e fixar anúncio no chat', () => {
    const onLaunchPoll = vi.fn();
    const onToggleHandout = vi.fn();
    const onToggleSticky = vi.fn();

    render(
      <MeetLiveEngagementModal
        isOpen={true}
        onClose={vi.fn()}
        engagementConfig={sampleConfig}
        liveActivePoll={null}
        liveReleasedHandoutIds={[]}
        liveStickyAnnouncement={null}
        onLaunchPoll={onLaunchPoll}
        onClosePoll={vi.fn()}
        onToggleHandout={onToggleHandout}
        onToggleSticky={onToggleSticky}
      />
    );

    fireEvent.click(screen.getByTestId('btn-launch-live-poll-poll-live-1'));
    expect(onLaunchPoll).toHaveBeenCalledWith(sampleConfig.polls[0]);

    fireEvent.click(screen.getByTestId('btn-toggle-live-handout-h-manual'));
    expect(onToggleHandout).toHaveBeenCalledWith('h-manual', true);

    fireEvent.click(screen.getByTestId('btn-toggle-live-sticky'));
    expect(onToggleSticky).toHaveBeenCalledWith(expect.objectContaining({ text: 'Link especial liberado!', enabled: true }));
  });

  it('exibe material liberado desde o início, material sob demanda e enquete ativa no overlay da call', () => {
    render(
      <MeetLiveEngagementOverlay
        slug="call-teste"
        engagementConfig={sampleConfig}
        liveActivePoll={sampleConfig.polls[0]}
        liveReleasedHandoutIds={['h-manual']}
      />
    );

    expect(screen.getByTestId('live-meet-poll-poll-live-1')).toBeInTheDocument();
    expect(screen.getByTestId('live-handout-download-h-start')).toHaveAttribute('href', 'https://cdn.b2/guia.pdf');
    expect(screen.getByTestId('live-handout-download-h-manual')).toHaveAttribute('href', 'https://cdn.b2/planilha.xlsx');
  });
});
