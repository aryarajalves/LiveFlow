import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MeetPreJoinForm from './MeetPreJoinForm';

describe('MeetPreJoinForm - Foto / Logo do Usuário', () => {
  const baseProps = {
    name: 'Aryaraj',
    setName: vi.fn(),
    phone: '8599999999',
    setPhone: vi.fn(),
    email: 'ary@teste.com',
    setEmail: vi.fn(),
    selectedDdi: '55',
    setSelectedDdi: vi.fn(),
    submitting: false,
    onSubmit: vi.fn((e) => e.preventDefault()),
  };

  it('deve exibir o campo para subir foto/logo e renderizar preview e botão remover quando houver avatarUrl', () => {
    const onAvatarFileChange = vi.fn();
    const onRemoveAvatar = vi.fn();

    const { rerender } = render(
      <MeetPreJoinForm
        {...baseProps}
        avatarUrl=""
        onAvatarFileChange={onAvatarFileChange}
        onRemoveAvatar={onRemoveAvatar}
      />
    );

    expect(screen.getByTestId('input-meet-avatar')).toBeInTheDocument();
    expect(screen.queryByTestId('meet-form-avatar-preview')).toBeNull();

    const fakeFile = new File(['img'], 'logo.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('input-meet-avatar'), { target: { files: [fakeFile] } });
    expect(onAvatarFileChange).toHaveBeenCalledWith(fakeFile);

    rerender(
      <MeetPreJoinForm
        {...baseProps}
        avatarUrl="data:image/jpeg;base64,FAKE_IMG"
        onAvatarFileChange={onAvatarFileChange}
        onRemoveAvatar={onRemoveAvatar}
      />
    );

    expect(screen.getByTestId('meet-form-avatar-preview')).toHaveAttribute('src', 'data:image/jpeg;base64,FAKE_IMG');
    fireEvent.click(screen.getByTestId('btn-remove-meet-avatar'));
    expect(onRemoveAvatar).toHaveBeenCalledTimes(1);
  });
});
