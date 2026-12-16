import { useState, useEffect } from 'react';
import { Menu } from 'lucide-react';
import './App.css';
import Sidebar from './components/Sidebar';
import Login from './components/Login';
import UserManagement from './components/UserManagement';
import SystemManagement from './components/system/SystemManagement';
import Register from './components/Register';
import ResetPassword from './components/ResetPassword';
import LogoutConfirmModal from './components/LogoutConfirmModal';
import { WebinarRoom } from './components/webinar-room';
import WebinarReplayRoom from './components/webinar-room/WebinarReplayRoom';
import { WebinarManagement } from './components/webinar-management';
import { WebinarLandingPage } from './components/webinar-landing';
import { useToast } from './context/ToastContext';
import { AUTH_EXPIRED_EVENT } from './services/authInterceptor';

function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedLiveWebinar, setSelectedLiveWebinar] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    const saved = localStorage.getItem('active_tab');
    // Telas cheias transitórias (live/landing) nunca devem ser a tela inicial persistida
    if (!saved || saved === 'webinar-live' || saved === 'webinar-landing') {
      return 'webinars';
    }
    return saved;
  });
  const [pathname, setPathname] = useState(window.location.pathname);
  const { addToast } = useToast();

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    // Persiste apenas abas do painel principal (evita salvar telas cheias transitórias)
    if (tabId !== 'webinar-live' && tabId !== 'webinar-landing') {
      localStorage.setItem('active_tab', tabId);
    }
  };

  useEffect(() => {
    // Limpa estado residual no localStorage caso tenha ficado preso em webinar-live/landing
    const savedTab = localStorage.getItem('active_tab');
    if (savedTab === 'webinar-live' || savedTab === 'webinar-landing') {
      localStorage.setItem('active_tab', 'webinars');
    }

    // Check local storage for existing session
    const savedToken = localStorage.getItem('auth_token');
    const savedUser = localStorage.getItem('auth_user');
    if (savedToken && savedUser) {
      setToken(savedToken);
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        // ignore error
      }
    }

    // Ouvinte para logout automático quando o token expirar ou for invalidado
    const handleExpired = (event) => {
      setUser(null);
      setToken(null);
      setShowLogoutModal(false);
      const message =
        event?.detail?.message || 'Sua sessão expirou. Por favor, faça login novamente.';
      addToast(message, 'error');
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    };
  }, [addToast]);

  // Monitoramento contínuo de sessão ativa (impor 1 usuário logado por conta)
  useEffect(() => {
    if (!token || import.meta.env?.MODE === 'test') return;

    let isMounted = true;
    const checkActiveSession = async () => {
      try {
        await fetch('/api/v1/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } catch (_) {
        // Ignora falhas de conexão temporárias
      }
    };

    // Checagem periódica a cada 10 segundos
    const interval = setInterval(checkActiveSession, 10000);

    // Checar imediatamente ao focar na janela/aba
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkActiveSession();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Sincronizar logout ou troca de token entre abas do mesmo navegador
    const handleStorageChange = (e) => {
      if (e.key === 'auth_token') {
        if (!e.newValue) {
          setUser(null);
          setToken(null);
        } else if (e.newValue !== token) {
          setToken(e.newValue);
          const newUser = localStorage.getItem('auth_user');
          if (newUser) {
            try {
              setUser(JSON.parse(newUser));
            } catch (_) {}
          }
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      isMounted = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [token]);

  const handleLoginSuccess = (loggedInUser, userToken) => {
    setUser(loggedInUser);
    setToken(userToken);
  };

  const handlePromptLogout = () => {
    setShowLogoutModal(true);
  };

  const handleConfirmLogout = () => {
    setShowLogoutModal(false);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('active_tab');
    localStorage.removeItem('active_subtab_usermanagement');
    setUser(null);
    setToken(null);
  };

  // Se o caminho for de redefinição de senha (/reset-password)
  const isResetPasswordPage = pathname.includes('/reset-password');
  if (isResetPasswordPage) {
    return (
      <ResetPassword
        onResetSuccess={() => {
          window.location.href = '/';
        }}
      />
    );
  }

  // Se o caminho for de cadastro via convite (/register ou ?token=...)
  const isRegisterPage = pathname.includes('/register') || (window.location.search.includes('token=') && !isResetPasswordPage);

  if (isRegisterPage) {
    return (
      <Register
        onRegisterSuccess={() => {
          window.location.href = '/';
        }}
      />
    );
  }

  // Rota pública para a página de inscrição / captura de leads (/inscricao ou /landing)
  const isLandingPage = pathname.includes('/inscricao') || pathname.includes('/landing');
  if (isLandingPage) {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('slug') || 'vendas-automaticas';
    return (
      <WebinarLandingPage
        slug={slug}
        onJoinLive={(lead) => {
          window.location.href = `/live?slug=${lead.slug || slug}&name=${encodeURIComponent(lead.userName || '')}&lead_id=${lead.leadId || ''}`;
        }}
        onBack={() => {
          window.location.href = '/';
        }}
      />
    );
  }

  // Rota pública para a Sala de Replay (/replay?slug=...)
  if (pathname.includes('/replay')) {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('slug') || 'vendas-automaticas';
    return <WebinarReplayRoom slug={slug} />;
  }

  // Rota pública para a sala de transmissão ao vivo (/live ou /webinar)
  const isLivePage = pathname.includes('/live') || pathname.includes('/webinar');
  if (isLivePage) {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('slug') || 'vendas-automaticas';
    const userName = params.get('name');
    const leadId = params.get('lead_id') || '';
    const userPhone = params.get('phone') || '';

    // Se o visitante ainda não se cadastrou, exibe primeiro a página de captura antes do vídeo
    if (!userName) {
      return (
        <WebinarLandingPage
          slug={slug}
          onJoinLive={(lead) => {
            window.location.href = `/live?slug=${lead.slug || slug}&name=${encodeURIComponent(lead.userName || '')}&lead_id=${lead.leadId || ''}&phone=${encodeURIComponent(lead.phone || '')}`;
          }}
          onBack={() => {
            window.location.href = '/';
          }}
        />
      );
    }

    return (
      <WebinarRoom
        slug={slug}
        userName={userName}
        leadId={leadId}
        userPhone={userPhone}
        isSuperAdmin={Boolean(user?.role === 'superadmin')}
        currentUserId={user?.id ?? null}
        onBack={() => {
          window.location.href = '/';
        }}
      />
    );
  }

  // Se o usuário não está autenticado, exibe a tela de Login
  if (!user || !token) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // Se autenticado, exibe a tela inicial com a Sidebar e as funcionalidades
  const isSuperAdmin = user?.role === 'superadmin';

  // Na Landing Page ou na Sala de Live, fecha a Sidebar e ocupa 100% da tela
  if (isSuperAdmin && activeTab === 'webinar-landing') {
    return (
      <WebinarLandingPage
        slug={selectedLiveWebinar?.slug || 'vendas-automaticas'}
        initialData={selectedLiveWebinar}
        onJoinLive={(lead) => {
          setSelectedLiveWebinar((prev) => ({
            ...prev,
            userName: lead.userName,
            userEmail: lead.email,
            phone: lead.phone,
          }));
          handleSelectTab('webinar-live');
        }}
        onBack={() => handleSelectTab('webinars')}
      />
    );
  }

  if (isSuperAdmin && activeTab === 'webinar-live') {
    return (
      <WebinarRoom
        slug={selectedLiveWebinar?.slug}
        title={selectedLiveWebinar?.title}
        videoUrl={selectedLiveWebinar?.videoUrl}
        logoUrl={selectedLiveWebinar?.logoUrl}
        scriptedMessages={selectedLiveWebinar?.scriptedMessages}
        offer={selectedLiveWebinar?.offer}
        userName={selectedLiveWebinar?.userName || user?.name || 'Super Admin'}
        isSuperAdmin={true}
        onBack={() => handleSelectTab('webinars')}
      />
    );
  }

  return (
    <div className="app-container">
      <header className="mobile-admin-topbar" data-testid="mobile-admin-topbar">
        <div className="logo-container" style={{ paddingLeft: 0 }}>
          <div className="logo-icon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
          <span className="logo-text">LiveFlow</span>
        </div>
        <button
          type="button"
          className="mobile-menu-toggle-btn"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Abrir menu"
          data-testid="btn-open-mobile-menu"
        >
          <Menu size={20} />
        </button>
      </header>
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={user}
        onLogout={handlePromptLogout}
        isMobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <main className="main-content" aria-label="Conteúdo Principal">
        {isSuperAdmin ? (
          <>
            {activeTab === 'webinars' && (
              <WebinarManagement
                onOpenLiveWebinar={(wb) => {
                  window.open(`/live?slug=${wb.slug}`, '_blank');
                }}
              />
            )}
            {activeTab === 'users' && <UserManagement currentUser={user} />}
            {(activeTab === 'system' || activeTab === 'backup' || activeTab === 'logs' || activeTab === 'infrastructure') && (
              <SystemManagement
                currentUser={user}
                initialSubtab={activeTab === 'system' ? 'infrastructure' : activeTab}
              />
            )}
          </>
        ) : (
          <div className="restricted-access-container user-welcome-container" data-testid="restricted-access-screen">
            <div className="restricted-card user-welcome-card">
              <div className="user-welcome-icon-box">
                <div className="welcome-avatar-badge" data-testid="welcome-avatar-badge">
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </div>
              </div>
              <h2>Olá, {user?.name || 'Usuário'}!</h2>
              <p className="welcome-subtext">
                Bem-vindo ao <strong>LiveFlow</strong>. Sua conta está ativa e pronta para uso.
              </p>

              <div className="welcome-info-grid">
                <div className="welcome-info-item">
                  <span className="info-item-label">E-mail</span>
                  <span className="info-item-value">{user?.email || '—'}</span>
                </div>
                <div className="welcome-info-item">
                  <span className="info-item-label">Status</span>
                  <span className="info-item-badge status-active">
                    <span className="status-dot"></span> Ativo
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onConfirm={handleConfirmLogout}
        onClose={() => setShowLogoutModal(false)}
      />
    </div>
  );
}

export default App;
