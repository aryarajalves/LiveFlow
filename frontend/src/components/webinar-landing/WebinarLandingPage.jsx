import React, { useState, useEffect } from 'react';
import { Clock, Play, Users, CheckCircle, ShieldCheck, ArrowRight, Sparkles, ArrowLeft } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { DEFAULT_LANDING_CONFIG } from '../webinar-management/WebinarLandingEditor';
import MeetPreJoinPreview from './MeetPreJoinPreview';
import MeetPreJoinScreen from './MeetPreJoinScreen';
import './webinar-landing.css';

const COUNTRY_DDI_LIST = [
  { code: '55', flag: '🇧🇷', name: 'Brasil (+55)' },
  { code: '351', flag: '🇵🇹', name: 'Portugal (+351)' },
  { code: '1', flag: '🇺🇸', name: 'Estados Unidos (+1)' },
  { code: '34', flag: '🇪🇸', name: 'Espanha (+34)' },
  { code: '54', flag: '🇦🇷', name: 'Argentina (+54)' },
  { code: '52', flag: '🇲🇽', name: 'México (+52)' },
  { code: '56', flag: '🇨🇱', name: 'Chile (+56)' },
  { code: '57', flag: '🇨🇴', name: 'Colômbia (+57)' },
  { code: '598', flag: '🇺🇾', name: 'Uruguai (+598)' },
  { code: '595', flag: '🇵🇾', name: 'Paraguai (+595)' },
  { code: '44', flag: '🇬🇧', name: 'Reino Unido (+44)' },
  { code: '33', flag: '🇫🇷', name: 'França (+33)' },
  { code: '49', flag: '🇩🇪', name: 'Alemanha (+49)' },
  { code: '39', flag: '🇮🇹', name: 'Itália (+39)' },
  { code: '81', flag: '🇯🇵', name: 'Japão (+81)' },
];

export default function WebinarLandingPage({
  slug = 'vendas-automaticas',
  initialData,
  onJoinLive,
  onBack,
}) {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedDdi, setSelectedDdi] = useState('55');

  const [webinarInfo, setWebinarInfo] = useState(() => ({
    title: initialData?.title || 'Como Multiplicar Suas Vendas com Lives Automáticas Gravadas',
    transmissionType: initialData?.transmissionType || 'recorded',
    meetUrl: initialData?.meetUrl || '',
    scheduleType: initialData?.scheduleType || 'just_in_time',
    durationMinutes: initialData?.durationMinutes || 45,
    baseViewers: initialData?.baseViewers || 420,
    logoUrl: initialData?.logoUrl || '',
    landingPageConfig: initialData?.landingPageConfig || null,
    nextSessionSeconds: 540, // 9 min padrão para demo
  }));

  const [countdown, setCountdown] = useState(540);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
  });

  // Carrega informações públicas da transmissão via API
  useEffect(() => {
    let isMounted = true;
    const fetchLanding = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/v1/webinars/public/${slug}/landing`);
        if (res.ok) {
          const data = await res.json();
          if (!isMounted) return;
          setWebinarInfo({
            title: data.title,
            transmissionType: data.transmission_type || 'recorded',
            meetUrl: data.meet_url || initialData?.meetUrl || '',
            scheduleType: data.schedule_type,
            durationMinutes: Math.round(data.duration_seconds / 60),
            baseViewers: data.base_viewers,
            logoUrl: data.logo_url || initialData?.logoUrl || '',
            landingPageConfig: data.landing_page_config || initialData?.landingPageConfig || null,
            nextSessionSeconds: data.next_session_seconds,
          });
          setCountdown(data.next_session_seconds || 0);
        }
      } catch {
        // Fallback silencioso para dados locais
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchLanding();
    return () => {
      isMounted = false;
    };
  }, [slug]);

  // Cronômetro regressivo da próxima sessão Just-in-Time
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const formatCountdown = (totalSec) => {
    if (totalSec <= 0) return '00:00';
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      addToast('Por favor, digite seu nome completo.', 'error');
      return;
    }
    if (!formData.phone.trim() || formData.phone.trim().length < 8) {
      addToast('Por favor, informe um WhatsApp válido com DDD.', 'error');
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      addToast('Por favor, informe um e-mail válido.', 'error');
      return;
    }

    const cleanPhone = formData.phone.trim();
    const formattedPhone = `+${selectedDdi} ${cleanPhone}`;

    setSubmitting(true);
    try {
      // Captura UTMs da URL
      const urlParams = new URLSearchParams(window.location.search);
      const payload = {
        name: formData.name.trim(),
        phone: formattedPhone,
        email: formData.email.trim(),
        utm_source: urlParams.get('utm_source') || undefined,
        utm_medium: urlParams.get('utm_medium') || undefined,
        utm_campaign: urlParams.get('utm_campaign') || undefined,
      };

      const res = await fetch(`/api/v1/webinars/public/${slug}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || 'Falha ao registrar inscrição.');
      }

      const attendee = await res.json();
      try {
        const localKey = `hotwebinar_attendees_${slug}`;
        const existing = JSON.parse(localStorage.getItem(localKey) || '[]');
        localStorage.setItem(localKey, JSON.stringify([attendee, ...existing]));
      } catch {}

      const targetMeet = attendee.meet_url || webinarInfo.meetUrl;
      if (webinarInfo.transmissionType === 'google_meet' && targetMeet) {
        addToast('Inscrição confirmada! Redirecionando para o Google Meet...', 'success');
        if (onJoinLive) {
          onJoinLive({
            slug,
            leadId: attendee.id,
            userName: attendee.name,
            email: attendee.email,
            phone: attendee.phone,
            meetUrl: targetMeet,
          });
        }
        window.location.href = targetMeet;
        return;
      }

      addToast('Inscrição confirmada! Entrando na sala...', 'success');

      if (onJoinLive) {
        onJoinLive({
          slug,
          leadId: attendee.id,
          userName: attendee.name,
          email: attendee.email,
          phone: attendee.phone,
        });
      }
    } catch (error) {
      // Se a API estiver offline, permite entrar na live em modo local
      const localAttendee = {
        id: `lead-${Date.now()}`,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formattedPhone,
        created_at: new Date().toISOString(),
      };
      try {
        const localKey = `hotwebinar_attendees_${slug}`;
        const existing = JSON.parse(localStorage.getItem(localKey) || '[]');
        localStorage.setItem(localKey, JSON.stringify([localAttendee, ...existing]));
      } catch {}

      if (webinarInfo.transmissionType === 'google_meet' && webinarInfo.meetUrl) {
        addToast('Inscrição confirmada! Redirecionando para o Google Meet...', 'success');
        if (onJoinLive) {
          onJoinLive({
            slug,
            userName: formData.name.trim(),
            email: formData.email.trim(),
            phone: formattedPhone,
            meetUrl: webinarInfo.meetUrl,
          });
        }
        window.location.href = webinarInfo.meetUrl;
        return;
      }

      addToast('Inscrição confirmada! Redirecionando para a transmissão...', 'success');
      if (onJoinLive) {
        onJoinLive({
          slug,
          userName: formData.name.trim(),
          email: formData.email.trim(),
          phone: formattedPhone,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isLiveMeeting =
    webinarInfo.transmissionType === 'live_meeting' ||
    webinarInfo.transmissionType === 'google_meet' ||
    webinarInfo.transmissionType === 'live';

  if (isLiveMeeting) {
    return (
      <MeetPreJoinScreen
        slug={slug}
        webinarInfo={webinarInfo}
        onJoinLive={onJoinLive}
        onBack={onBack}
      />
    );
  }

  const landingConfig = {
    ...DEFAULT_LANDING_CONFIG,
    ...(webinarInfo.landingPageConfig || {}),
  };

  return (
    <div className="webinar-landing-page" data-testid="webinar-landing-page">
      {/* Background Decorativo Neon */}
      <div className="landing-ambient-glow" />

      {onBack && (
        <div style={{ position: 'fixed', top: '16px', left: '16px', zIndex: 100 }}>
          <button
            type="button"
            onClick={onBack}
            data-testid="landing-back-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#f1f5f9',
              padding: '8px 14px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 500,
              backdropFilter: 'blur(8px)',
            }}
          >
            <ArrowLeft size={16} />
            <span>Voltar ao Painel</span>
          </button>
        </div>
      )}

      {/* Hero Principal */}
      <main className="landing-main-container">
        <div className="landing-hero-grid">
          {/* Coluna da Esquerda: Copy Persuasiva */}
          <div className="landing-copy-column">
            {webinarInfo.logoUrl && (
              <div className="landing-brand-logo-container" style={{ marginBottom: '16px' }}>
                <img
                  src={webinarInfo.logoUrl}
                  alt="Logo da Transmissão"
                  data-testid="landing-custom-logo"
                  style={{ maxHeight: '42px', maxWidth: '160px', objectFit: 'contain' }}
                />
              </div>
            )}
            <div className="landing-live-badge">
              <span className="live-pulse-dot" />
              <span>{landingConfig.badgeText}</span>
            </div>

            <h1 className="landing-main-title" data-testid="landing-title">
              {webinarInfo.title}
            </h1>

            <p className="landing-subtitle">
              {landingConfig.subtitle}
            </p>

            {/* Preview estilo Google Meet com Câmera, Microfone e Fone */}
            <MeetPreJoinPreview userName={formData.name} />

            {/* Benefícios Rápidos */}
            <div className="landing-benefits-list">
              <div className="benefit-item">
                <CheckCircle size={18} className="benefit-icon" />
                <span>{landingConfig.benefit1}</span>
              </div>
              <div className="benefit-item">
                <CheckCircle size={18} className="benefit-icon" />
                <span>{landingConfig.benefit2}</span>
              </div>
              <div className="benefit-item">
                <CheckCircle size={18} className="benefit-icon" />
                <span>{landingConfig.benefit3}</span>
              </div>
            </div>

            {/* Prova Social */}
            <div className="landing-social-proof">
              <div className="social-proof-avatars">
                <div className="avatar av-1">R</div>
                <div className="avatar av-2">C</div>
                <div className="avatar av-3">M</div>
                <div className="avatar av-4">+4k</div>
              </div>
              <div className="social-proof-text">
                <strong>{landingConfig.socialProofCount}</strong>
                <span>{landingConfig.socialProofText}</span>
              </div>
            </div>
          </div>

          {/* Coluna da Direita: Card de Inscrição */}
          <div className="landing-card-column">
            <div className="landing-registration-card">
              {/* Box de Contagem Regressiva Just-in-Time */}
              <div className="countdown-ribbon" data-testid="countdown-ribbon">
                <Clock size={16} className="clock-icon" />
                <span>
                  {countdown > 0 ? (
                    <>A próxima sessão começa em: <strong>{formatCountdown(countdown)}</strong></>
                  ) : (
                    <>Sessão <strong>AO VIVO</strong> em andamento!</>
                  )}
                </span>
              </div>

              <div className="card-header-box">
                <h2>{landingConfig.cardTitle}</h2>
                <p>{landingConfig.cardSubtitle}</p>
              </div>

              <form onSubmit={handleSubmit} className="registration-form" data-testid="registration-form">
                <div className="form-group">
                  <label className="form-label">Seu Nome Completo</label>
                  <input
                    type="text"
                    className="landing-input"
                    placeholder="Ex: João Silva"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                    data-testid="input-attendee-name"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">WhatsApp (com DDD)</label>
                  <div className="phone-input-group">
                    <select
                      className="landing-ddi-select"
                      value={selectedDdi}
                      onChange={(e) => setSelectedDdi(e.target.value)}
                      data-testid="select-attendee-ddi"
                      aria-label="DDI do País"
                    >
                      {COUNTRY_DDI_LIST.map((c) => (
                        <option key={c.code} value={c.code} title={c.name}>
                          +{c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      className="landing-input"
                      placeholder="Ex: (11) 98765-4321"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      required
                      data-testid="input-attendee-phone"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Seu Melhor E-mail</label>
                  <input
                    type="email"
                    className="landing-input"
                    placeholder="Ex: joao@email.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                    data-testid="input-attendee-email"
                  />
                </div>

                <button
                  type="submit"
                  className="landing-cta-btn"
                  disabled={submitting}
                  data-testid="submit-registration-btn"
                >
                  {submitting ? (
                    <span>Liberando seu acesso...</span>
                  ) : (
                    <>
                      <span>{landingConfig.buttonText}</span>
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>

                <div className="security-notice">
                  <ShieldCheck size={14} className="shield-icon" />
                  <span>Seus dados estão 100% seguros. Acesso liberado sem spam.</span>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
