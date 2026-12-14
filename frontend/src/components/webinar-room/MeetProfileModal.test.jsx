import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetProfileModal from './MeetProfileModal';

describe('MeetProfileModal - Edição de Minhas Informações', () => {
  it('não deve renderizar quando isOpen for false', () => {
    render(<MeetProfileModal isOpen={false} onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.queryByTestId('meet-profile-modal')).toBeNull();
  });

  it('deve preencher nome/WhatsApp/foto iniciais, não fechar ao clicar no backdrop e salvar alterações', () => {
    const onClose = vi.fn();
    const onSave = vi.fn();

    render(
      <MeetProfileModal
        isOpen={true}
        initialName="Aryaraj"
        initialPhone="+55 8599999999"
        initialAvatarUrl="data:image/jpeg;base64,OLD"
        onClose={onClose}
        onSave={onSave}
      />
    );

    expect(screen.getByTestId('meet-profile-modal')).toBeInTheDocument();
    expect(screen.getByTestId('profile-modal-avatar-preview')).toHaveAttribute('src', 'data:image/jpeg;base64,OLD');

    // Clicar no backdrop não fecha
    fireEvent.click(screen.getByTestId('meet-profile-modal-backdrop'));
    expect(onClose).not.toHaveBeenCalled();

    // Edita nome e remove foto
    fireEvent.change(screen.getByTestId('input-profile-name'), { target: { value: 'Aryaraj Pro' } });
    fireEvent.change(screen.getByTestId('input-profile-phone'), { target: { value: '+55 8588888888' } });
    fireEvent.click(screen.getByTestId('btn-remove-profile-avatar'));

    fireEvent.click(screen.getByTestId('btn-save-profile-modal'));
    expect(onSave).toHaveBeenCalledWith({
      name: 'Aryaraj Pro',
      phone: '+55 8588888888',
      avatarUrl: '',
    });
  });
});
