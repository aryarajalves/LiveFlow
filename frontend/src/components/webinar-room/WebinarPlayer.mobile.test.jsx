import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import WebinarPlayer from './WebinarPlayer';

describe('Responsividade Mobile (Player Fullscreen, Auto-Hide e CSS sem cortes)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('mostra controles ao tocar no player e oculta automaticamente após 3s para não tampar legendas', () => {
    render(<WebinarPlayer videoUrl="https://cdn.example.com/live.mp4" title="Live Mobile" />);
    const container = screen.getByTestId('webinar-player-container');
    const controls = screen.getByTestId('safe-player-controls');

    expect(controls).not.toHaveClass('is-visible');

    fireEvent.touchStart(container);
    expect(controls).toHaveClass('is-visible');

    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(controls).not.toHaveClass('is-visible');
  });

  it('ao entrar em tela cheia tenta travar orientação em paisagem (landscape) e destrava ao sair', async () => {
    const lockMock = vi.fn().mockResolvedValue(undefined);
    const unlockMock = vi.fn();
    Object.defineProperty(window, 'screen', {
      configurable: true,
      value: { orientation: { lock: lockMock, unlock: unlockMock } },
    });

    render(<WebinarPlayer videoUrl="https://cdn.example.com/live.mp4" title="Live Mobile" />);
    const container = screen.getByTestId('webinar-player-container');
    container.requestFullscreen = vi.fn().mockResolvedValue(undefined);

    await act(async () => {
      fireEvent.click(screen.getByTestId('toggle-fullscreen-button'));
      await Promise.resolve();
    });

    expect(container.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(lockMock).toHaveBeenCalledWith('landscape');

    // Simula saída da tela cheia
    fireEvent(document, new Event('fullscreenchange'));
    expect(unlockMock).toHaveBeenCalled();
  });

  it('garante CSS responsivo sem corte lateral (contain, 100dvh, minmax e overflow-x hidden)', () => {
    const playerCss = fs.readFileSync(path.resolve(__dirname, 'webinar-player.css'), 'utf-8');
    const roomCss = fs.readFileSync(path.resolve(__dirname, 'webinar-room.css'), 'utf-8');
    const landingCss = fs.readFileSync(path.resolve(__dirname, '../webinar-landing/webinar-landing.css'), 'utf-8');
    const prejoinCss = fs.readFileSync(path.resolve(__dirname, '../webinar-landing/meet-prejoin-screen.css'), 'utf-8');
    const previewCss = fs.readFileSync(path.resolve(__dirname, '../webinar-landing/meet-prejoin-preview.css'), 'utf-8');

    expect(playerCss).toContain('object-fit: contain;');
    expect(playerCss).not.toContain('object-fit: cover;');
    expect(roomCss).toContain('min-height: 100dvh;');
    expect(landingCss).toContain('grid-template-columns: minmax(0, 1fr);');
    expect(prejoinCss).toContain('overflow-x: hidden;');
    expect(previewCss).not.toContain('min-height: 300px;');
  });
});
