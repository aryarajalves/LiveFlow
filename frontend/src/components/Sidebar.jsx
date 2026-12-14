import React from 'react';
import { Users, LogOut, Video, Sliders } from 'lucide-react';

export default function Sidebar({ activeTab = 'webinars', onSelectTab, user, onLogout }) {
  const isSuperAdmin = user?.role === 'superadmin';

  // Categorias de navegação do sistema (exclusivo para superadmin)
  const menuCategories = isSuperAdmin
    ? [
        {
          title: 'Transmissões',
          items: [
            { id: 'webinars', label: 'Gerenciar Webinars', icon: Video },
          ],
        },
        {
          title: 'Administração',
          items: [
            { id: 'users', label: 'Gestão de Usuário', icon: Users },
            {
              id: 'system',
              label: 'Sistema & Infraestrutura',
              icon: Sliders,
              matches: ['system', 'infrastructure', 'backup', 'logs', 'audit'],
            },
          ],
        },
      ]
    : [];

  const handleSelect = (id) => {
    if (onSelectTab) {
      onSelectTab(id);
    }
  };

  const userName = user?.name || 'Super Admin';
  const userEmail = user?.email || 'aryarajmarketing@gmail.com';
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <aside className="sidebar" aria-label="Menu Lateral">
      <div className="sidebar-top">
        {/* Logo header */}
        <div className="logo-container">
          <div className="logo-icon" data-testid="logo-icon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
          <span className="logo-text">LiveFlow</span>
        </div>

        {/* Navigation Categories */}
        <nav className="nav-menu">
          {menuCategories.map((category) => (
            <div key={category.title} className="nav-category-group">
              <span className="nav-category-title">{category.title}</span>
              {category.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.matches
                  ? item.matches.includes(activeTab)
                  : activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-button ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelect(item.id)}
                    data-testid={`nav-item-${item.id}`}
                  >
                    <Icon className="nav-icon" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* User profile footer with Logout */}
      <div className="sidebar-footer">
        <div className="user-profile">
          <div className="avatar" data-testid="user-avatar">{userInitial}</div>
          <div className="user-info">
            <span className="user-name">{userName}</span>
            <span className="user-email">{userEmail}</span>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="logout-button"
              title="Sair"
              data-testid="logout-btn"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
