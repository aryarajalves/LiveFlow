import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Sidebar from './Sidebar';

describe('Sidebar Component', () => {
  it('renders "LiveFlow" title and logo', () => {
    render(<Sidebar />);
    expect(screen.getByText('LiveFlow')).toBeInTheDocument();
    expect(screen.getByTestId('logo-icon')).toBeInTheDocument();
  });

  it('renders categories and buttons only for superadmin', () => {
    // Superadmin vê as categorias e os botões
    const superAdminUser = { name: 'Super Admin', email: 'admin@test.com', role: 'superadmin' };
    const { unmount } = render(<Sidebar user={superAdminUser} />);
    expect(screen.getByText('Transmissões')).toBeInTheDocument();
    expect(screen.getByText('Administração')).toBeInTheDocument();
    expect(screen.getByText('Gerenciar Webinars')).toBeInTheDocument();
    expect(screen.queryByText('Sala de Live (Demo)')).not.toBeInTheDocument();
    expect(screen.getByText('Gestão de Usuário')).toBeInTheDocument();
    expect(screen.getByText('Sistema & Infraestrutura')).toBeInTheDocument();
    unmount();

    // Usuário comum NÃO vê os botões
    const regularUser = { name: 'Comum', email: 'comum@test.com', role: 'user' };
    render(<Sidebar user={regularUser} />);
    expect(screen.queryByText('Transmissões')).not.toBeInTheDocument();
    expect(screen.queryByText('Administração')).not.toBeInTheDocument();
    expect(screen.queryByText('Gerenciar Webinars')).not.toBeInTheDocument();
    expect(screen.queryByText('Sistema & Infraestrutura')).not.toBeInTheDocument();
    expect(screen.queryByText('Gestão de Usuário')).not.toBeInTheDocument();
  });

  it('renders user profile details and logout button', () => {
    const handleLogout = vi.fn();
    const user = { name: 'Super Admin', email: 'aryarajmarketing@gmail.com', role: 'superadmin' };
    render(<Sidebar user={user} onLogout={handleLogout} />);

    expect(screen.getByText('Super Admin')).toBeInTheDocument();
    expect(screen.getByText('aryarajmarketing@gmail.com')).toBeInTheDocument();
    expect(screen.getByTestId('user-avatar')).toHaveTextContent('S');

    const logoutBtn = screen.getByTestId('logout-btn');
    fireEvent.click(logoutBtn);
    expect(handleLogout).toHaveBeenCalled();
  });

  it('allows clicking buttons and changing active state for superadmin', () => {
    const onSelectTabMock = vi.fn();
    const superAdminUser = { name: 'Super Admin', email: 'admin@test.com', role: 'superadmin' };
    render(<Sidebar user={superAdminUser} activeTab="webinars" onSelectTab={onSelectTabMock} />);

    const systemBtn = screen.getByTestId('nav-item-system');
    fireEvent.click(systemBtn);
    expect(onSelectTabMock).toHaveBeenCalledWith('system');
  });

  it('sets active class properly on "Sistema & Infraestrutura" tab when activeTab is system or infrastructure', () => {
    const superAdminUser = { name: 'Super Admin', email: 'admin@test.com', role: 'superadmin' };
    const { rerender } = render(<Sidebar user={superAdminUser} activeTab="infrastructure" />);

    const systemBtn = screen.getByTestId('nav-item-system');
    expect(systemBtn).toHaveClass('active');
    expect(systemBtn).toHaveTextContent('Sistema & Infraestrutura');

    rerender(<Sidebar user={superAdminUser} activeTab="system" />);
    expect(systemBtn).toHaveClass('active');
  });
});
