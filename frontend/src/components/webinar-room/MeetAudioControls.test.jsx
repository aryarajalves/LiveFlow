import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetParticipantTile from './MeetParticipantTile';
import MeetControlsDock from './MeetControlsDock';

describe('Controles de Áudio Local (Volume Individual e Mutar Fone de Ouvido)', () => {
  it('permite ajustar o volume individual de um participante remoto e silencia quando deafen está ativo', () => {
    const onChangeVolume = vi.fn();
    const peer = { id: 'p-1', name: 'Hok', stream: { id: 'stream-1' }, cameraOn: false, micOn: true };

    const { rerender } = render(
      <MeetParticipantTile
        peer={peer}
        isLocal={false}
        peerVolume={100}
        isDeafened={false}
        onChangeVolume={onChangeVolume}
        onAttachStream={vi.fn()}
      />
    );

    const audioEl = screen.getByTestId('meet-peer-audio-p-1');
    expect(audioEl.volume).toBe(1);
    expect(audioEl.muted).toBe(false);

    // Por padrão aparece apenas no hover do contato (sem classe always-visible)
    const volBtn = screen.getByTestId('btn-peer-volume-p-1');
    expect(volBtn).not.toHaveClass('always-visible');

    // Abre o popover de volume e altera para 35%
    fireEvent.click(volBtn);
    expect(volBtn).toHaveClass('always-visible');
    const slider = screen.getByTestId('slider-peer-volume-p-1');
    fireEvent.change(slider, { target: { value: '35' } });
    expect(onChangeVolume).toHaveBeenCalledWith(35);

    // Re-renderiza com volume 35%
    rerender(
      <MeetParticipantTile
        peer={peer}
        isLocal={false}
        peerVolume={35}
        isDeafened={false}
        onChangeVolume={onChangeVolume}
        onAttachStream={vi.fn()}
      />
    );
    expect(screen.getByTestId('meet-peer-audio-p-1').volume).toBeCloseTo(0.35, 2);
    expect(screen.getByTestId('meet-peer-audio-p-1').muted).toBe(false);

    // Re-renderiza com fone mutado (isDeafened = true)
    rerender(
      <MeetParticipantTile
        peer={peer}
        isLocal={false}
        peerVolume={35}
        isDeafened={true}
        onChangeVolume={onChangeVolume}
        onAttachStream={vi.fn()}
      />
    );
    expect(screen.getByTestId('meet-peer-audio-p-1').muted).toBe(true);
  });

  it('exibe botão Mutar Fone de Ouvido no MeetControlsDock e aciona onToggleDeafen', () => {
    const onToggleDeafen = vi.fn();
    const { rerender } = render(
      <MeetControlsDock
        micOn={true}
        cameraOn={true}
        isDeafened={false}
        onToggleDeafen={onToggleDeafen}
      />
    );

    const deafenBtn = screen.getByTestId('btn-meet-deafen');
    expect(deafenBtn).not.toHaveClass('is-off');
    fireEvent.click(deafenBtn);
    expect(onToggleDeafen).toHaveBeenCalledTimes(1);

    rerender(
      <MeetControlsDock
        micOn={true}
        cameraOn={true}
        isDeafened={true}
        onToggleDeafen={onToggleDeafen}
      />
    );
    expect(screen.getByTestId('btn-meet-deafen')).toHaveClass('is-off');
  });
});
