import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import WebinarLandingEditor, { DEFAULT_LANDING_CONFIG } from './WebinarLandingEditor';

describe('WebinarLandingEditor (Aba de Edição de Textos da Página de Inscrição)', () => {
  it('deve carregar com os valores padrão quando nenhum config é fornecido', () => {
    const mockChange = vi.fn();
    render(<WebinarLandingEditor config={{}} onChange={mockChange} />);

    expect(screen.getByTestId('input-landing-badge')).toHaveValue(DEFAULT_LANDING_CONFIG.badgeText);
    expect(screen.getByTestId('input-landing-subtitle')).toHaveValue(DEFAULT_LANDING_CONFIG.subtitle);
    expect(screen.getByTestId('input-landing-benefit1')).toHaveValue(DEFAULT_LANDING_CONFIG.benefit1);
    expect(screen.getByTestId('input-landing-cardtitle')).toHaveValue(DEFAULT_LANDING_CONFIG.cardTitle);
    expect(screen.getByTestId('input-landing-btntext')).toHaveValue(DEFAULT_LANDING_CONFIG.buttonText);
  });

  it('deve disparar onChange ao editar campos de texto', () => {
    const mockChange = vi.fn();
    render(<WebinarLandingEditor config={{}} onChange={mockChange} />);

    const badgeInput = screen.getByTestId('input-landing-badge');
    fireEvent.change(badgeInput, { target: { value: 'NOVA TURMA EXCLUSIVA' } });

    expect(mockChange).toHaveBeenCalledWith(
      expect.objectContaining({
        badgeText: 'NOVA TURMA EXCLUSIVA',
      })
    );
  });
});
