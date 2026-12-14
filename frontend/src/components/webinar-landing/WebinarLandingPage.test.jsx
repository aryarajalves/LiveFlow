import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import WebinarLandingPage from './WebinarLandingPage';
import { ToastProvider } from '../../context/ToastContext';

describe('WebinarLandingPage (Página de Inscrição & Captura de Leads)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const renderWithToast = (ui) => {
    return render(<ToastProvider>{ui}</ToastProvider>);
  };

  it('deve renderizar o título da masterclass, benefícios e prova social', () => {
    renderWithToast(
      <WebinarLandingPage
        slug="vendas-automaticas"
        initialData={{
          title: 'Como Vender no Automático com Lives',
          durationMinutes: 45,
          baseViewers: 350,
        }}
      />
    );

    expect(screen.getByTestId('landing-title')).toHaveTextContent('Como Vender no Automático com Lives');
    expect(screen.getByText(/SESSÃO EXCLUSIVA 100% ONLINE & GRATUITA/i)).toBeInTheDocument();
    expect(screen.getByText(/Roteiro de chat programado que parece 100% orgânico/i)).toBeInTheDocument();
    expect(screen.getByText(/4.200 infoprodutores e afiliados/i)).toBeInTheDocument();
  });

  it('deve exibir a faixa de contagem regressiva Just-in-Time', () => {
    renderWithToast(<WebinarLandingPage slug="vendas-automaticas" />);

    const ribbon = screen.getByTestId('countdown-ribbon');
    expect(ribbon).toBeInTheDocument();
    expect(ribbon).toHaveTextContent(/A próxima sessão começa em:/i);
  });

  it('deve validar campos obrigatórios antes do envio', () => {
    renderWithToast(<WebinarLandingPage slug="vendas-automaticas" />);

    const submitBtn = screen.getByTestId('submit-registration-btn');
    fireEvent.click(submitBtn);

    // Inputs possuem atributo required nativo
    expect(screen.getByTestId('input-attendee-name')).toBeRequired();
    expect(screen.getByTestId('input-attendee-phone')).toBeRequired();
  });

  it('deve registrar lead com sucesso e acionar onJoinLive com telefone formatado', async () => {
    const mockJoin = vi.fn();
    let capturedBody = null;
    const fakeAttendee = {
      id: 99,
      webinar_id: 1,
      name: 'Carlos Oliveira',
      phone: '+55 (11) 99999-8888',
      email: 'carlos@teste.com',
    };

    global.fetch = vi.fn().mockImplementation((url, options) => {
      if (url.includes('/landing')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              title: 'Live de Teste',
              schedule_type: 'just_in_time',
              duration_seconds: 2700,
              base_viewers: 400,
              next_session_seconds: 300,
              next_session_formatted: 'Começa em 05:00',
            }),
        });
      }
      if (url.includes('/register') && options?.method === 'POST') {
        capturedBody = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(fakeAttendee),
        });
      }
      return Promise.reject(new Error('URL não mapeada'));
    });

    renderWithToast(
      <WebinarLandingPage
        slug="vendas-automaticas"
        onJoinLive={mockJoin}
      />
    );

    const ddiSelect = screen.getByTestId('select-attendee-ddi');
    expect(ddiSelect).toBeInTheDocument();
    expect(ddiSelect.value).toBe('55');

    // Deve exibir apenas os números no texto da opção
    const brazilOption = ddiSelect.querySelector('option[value="55"]');
    expect(brazilOption.textContent.trim()).toBe('+55');

    fireEvent.change(screen.getByTestId('input-attendee-name'), { target: { value: 'Carlos Oliveira' } });
    fireEvent.change(screen.getByTestId('input-attendee-phone'), { target: { value: '(11) 99999-8888' } });
    fireEvent.change(screen.getByTestId('input-attendee-email'), { target: { value: 'carlos@teste.com' } });

    fireEvent.click(screen.getByTestId('submit-registration-btn'));

    await waitFor(() => {
      expect(capturedBody).toEqual(expect.objectContaining({
        name: 'Carlos Oliveira',
        phone: '+55 (11) 99999-8888',
        email: 'carlos@teste.com',
      }));
      expect(mockJoin).toHaveBeenCalledWith({
        slug: 'vendas-automaticas',
        leadId: 99,
        userName: 'Carlos Oliveira',
        email: 'carlos@teste.com',
        phone: '+55 (11) 99999-8888',
      });
    });
  });

  it('deve permitir trocar o DDI para outro país (ex: Portugal +351)', async () => {
    const mockJoin = vi.fn();
    let capturedBody = null;

    global.fetch = vi.fn().mockImplementation((url, options) => {
      if (url.includes('/register') && options?.method === 'POST') {
        capturedBody = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ id: 101, name: 'João Santos', phone: capturedBody.phone, email: capturedBody.email }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    renderWithToast(<WebinarLandingPage slug="vendas-automaticas" onJoinLive={mockJoin} />);

    const ddiSelect = screen.getByTestId('select-attendee-ddi');
    fireEvent.change(ddiSelect, { target: { value: '351' } });
    expect(ddiSelect.value).toBe('351');

    fireEvent.change(screen.getByTestId('input-attendee-name'), { target: { value: 'João Santos' } });
    fireEvent.change(screen.getByTestId('input-attendee-phone'), { target: { value: '912345678' } });
    fireEvent.change(screen.getByTestId('input-attendee-email'), { target: { value: 'joao@portugal.pt' } });

    fireEvent.click(screen.getByTestId('submit-registration-btn'));

    await waitFor(() => {
      expect(capturedBody.phone).toBe('+351 912345678');
    });
  });

  it('deve renderizar textos customizados de landingPageConfig quando configurados', () => {
    const customConfig = {
      badgeText: 'MASTERCLASS AO VIVO REVELADA',
      subtitle: 'Aprenda os segredos para faturar 6 dígitos com webinars gravados.',
      benefit1: 'Copy validada com taxa de 12% de conversão',
      benefit2: 'Disparos no WhatsApp integrados',
      benefit3: 'Sem precisar aparecer nas câmeras',
      socialProofCount: '+10.000 alunos',
      socialProofText: 'em mais de 15 países',
      cardTitle: 'Reserve Seu Lugar Exclusivo',
      cardSubtitle: 'Vagas limitadas para a próxima turma.',
      buttonText: 'QUERO PARTICIPAR GRATUITAMENTE',
    };

    renderWithToast(
      <WebinarLandingPage
        slug="masterclass-vip"
        initialData={{
          title: 'Treinamento Alta Conversão',
          landingPageConfig: customConfig,
        }}
      />
    );

    expect(screen.getByText('MASTERCLASS AO VIVO REVELADA')).toBeInTheDocument();
    expect(screen.getByText('Aprenda os segredos para faturar 6 dígitos com webinars gravados.')).toBeInTheDocument();
    expect(screen.getByText('Copy validada com taxa de 12% de conversão')).toBeInTheDocument();
    expect(screen.getByText('Disparos no WhatsApp integrados')).toBeInTheDocument();
    expect(screen.getByText('Sem precisar aparecer nas câmeras')).toBeInTheDocument();
    expect(screen.getByText('+10.000 alunos')).toBeInTheDocument();
    expect(screen.getByText('em mais de 15 países')).toBeInTheDocument();
    expect(screen.getByText('Reserve Seu Lugar Exclusivo')).toBeInTheDocument();
    expect(screen.getByText('Vagas limitadas para a próxima turma.')).toBeInTheDocument();
    expect(screen.getByText('QUERO PARTICIPAR GRATUITAMENTE')).toBeInTheDocument();
  });

  it('deve renderizar a logo customizada da transmissão quando fornecida', () => {
    renderWithToast(
      <WebinarLandingPage
        slug="vendas-automaticas"
        initialData={{
          title: 'Aula com Logo Customizada',
          logoUrl: 'https://exemplo.com/minha-logo.png',
        }}
      />
    );

    const logo = screen.getByTestId('landing-custom-logo');
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute('src', 'https://exemplo.com/minha-logo.png');
  });

  it('não deve exibir botão de voltar ao painel para manter a página pública focada na conversão', () => {
    renderWithToast(
      <WebinarLandingPage
        slug="vendas-automaticas"
      />
    );

    expect(screen.queryByTestId('landing-back-btn')).not.toBeInTheDocument();
  });

  it('deve redirecionar para o Google Meet quando o webinar for do tipo google_meet', async () => {
    const mockJoin = vi.fn();
    const originalLocation = window.location;
    delete window.location;
    window.location = { href: '' };

    global.fetch = vi.fn().mockImplementation((url, options) => {
      if (url.includes('/landing')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              title: 'Reunião VIP de Alinhamento',
              transmission_type: 'google_meet',
              meet_url: 'https://meet.google.com/abc-defg-hij',
              duration_seconds: 3600,
              base_viewers: 50,
            }),
        });
      }
      if (url.includes('/register')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 99,
              name: 'Paulo Silva',
              meet_url: 'https://meet.google.com/abc-defg-hij',
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    renderWithToast(
      <WebinarLandingPage
        slug="reuniao-vip"
        initialData={{
          title: 'Reunião VIP de Alinhamento',
          transmissionType: 'google_meet',
          meetUrl: 'https://meet.google.com/abc-defg-hij',
        }}
        onJoinLive={mockJoin}
      />
    );

    fireEvent.change(screen.getByTestId('meet-name-input'), { target: { value: 'Paulo Silva' } });
    fireEvent.change(screen.getByTestId('meet-phone-input'), { target: { value: '11999998888' } });
    fireEvent.change(screen.getByTestId('meet-email-input'), { target: { value: 'paulo@exemplo.com' } });
    fireEvent.click(screen.getByTestId('meet-submit-btn'));

    await waitFor(() => {
      expect(mockJoin).toHaveBeenCalledWith(
        expect.objectContaining({
          userName: 'Paulo Silva',
          meetUrl: 'https://meet.google.com/abc-defg-hij',
        })
      );
      expect(window.location.href).toBe('https://meet.google.com/abc-defg-hij');
    });

    window.location = originalLocation;
  });

  it('deve renderizar o preview estilo Google Meet com controles de câmera, microfone e fone de ouvido', () => {
    renderWithToast(<WebinarLandingPage slug="vendas-automaticas" />);

    expect(screen.getByTestId('meet-prejoin-component')).toBeInTheDocument();
    expect(screen.getByTestId('meet-camera-box')).toBeInTheDocument();
    expect(screen.getByTestId('btn-toggle-mic')).toBeInTheDocument();
    expect(screen.getByTestId('btn-toggle-camera')).toBeInTheDocument();
    expect(screen.getByTestId('btn-toggle-headphone')).toBeInTheDocument();

    // Estado inicial: câmera desligada com placeholder e fone ligado
    expect(screen.getByTestId('meet-camera-off-state')).toBeInTheDocument();
    expect(screen.getByText(/A câmera está desligada/i)).toBeInTheDocument();
    expect(screen.getByText(/Microfone desligado/i)).toBeInTheDocument();
    expect(screen.getByText(/Fone de ouvido ativado/i)).toBeInTheDocument();

    // Ao digitar o nome, as iniciais no avatar devem ser atualizadas em tempo real
    fireEvent.change(screen.getByTestId('input-attendee-name'), { target: { value: 'João Silva' } });
    expect(screen.getByTestId('meet-avatar-circle')).toHaveTextContent('JS');

    // Alternar microfone (mutar e desmutar)
    const micBtn = screen.getByTestId('btn-toggle-mic');
    fireEvent.click(micBtn);
    expect(screen.getByText(/Microfone ligado/i)).toBeInTheDocument();
    fireEvent.click(micBtn);
    expect(screen.getByText(/Microfone desligado/i)).toBeInTheDocument();

    // Alternar fone de ouvido (mutar e desmutar)
    const phoneBtn = screen.getByTestId('btn-toggle-headphone');
    fireEvent.click(phoneBtn);
    expect(screen.getByText(/Fone de ouvido mudo/i)).toBeInTheDocument();
    fireEvent.click(phoneBtn);
    expect(screen.getByText(/Fone de ouvido ativado/i)).toBeInTheDocument();

    // Alternar câmera (ligar e desligar)
    const cameraBtn = screen.getByTestId('btn-toggle-camera');
    fireEvent.click(cameraBtn);
    fireEvent.click(cameraBtn);
    expect(screen.getByText(/A câmera está desligada/i)).toBeInTheDocument();
  });

  it('deve exibir botão de voltar ao painel quando onBack for fornecido e dispará-lo ao clicar', () => {
    const handleBackMock = vi.fn();
    renderWithToast(<WebinarLandingPage slug="vendas-automaticas" onBack={handleBackMock} />);

    const backBtn = screen.getByTestId('landing-back-btn');
    expect(backBtn).toBeInTheDocument();
    expect(backBtn).toHaveTextContent(/Voltar ao Painel/i);

    fireEvent.click(backBtn);
    expect(handleBackMock).toHaveBeenCalledTimes(1);
  });

  describe('MeetPreJoinScreen (Tela Clean estilo Google Meet para Live ao Vivo)', () => {
    it('deve renderizar a tela limpa sem botão de voltar ao painel, sem fazer login e com campos de nome, whatsapp e email', () => {
      renderWithToast(
        <WebinarLandingPage
          slug="reuniao-mentoria"
          initialData={{
            title: 'Mentoria Ao Vivo',
            transmissionType: 'live_meeting',
          }}
        />
      );

      // Deve renderizar o container Meet clean
      expect(screen.getByTestId('meet-prejoin-screen')).toBeInTheDocument();
      expect(screen.getByText('Como quer participar?')).toBeInTheDocument();
      expect(screen.getByTestId('meet-name-input')).toBeInTheDocument();
      expect(screen.getByTestId('meet-phone-input')).toBeInTheDocument();
      expect(screen.getByTestId('meet-email-input')).toBeInTheDocument();
      expect(screen.getByTestId('meet-ddi-select')).toBeInTheDocument();
      expect(screen.getByTestId('meet-char-counter')).toHaveTextContent('0/60');
      expect(screen.getByTestId('meet-submit-btn')).toHaveTextContent(/Pedir para participar/i);
      expect(screen.getByTestId('meet-submit-btn')).toBeDisabled();

      // Certifica que botão de voltar ao painel e botão de fazer login foram 100% removidos
      expect(screen.queryByTestId('meet-back-btn')).not.toBeInTheDocument();
      expect(screen.queryByText(/Fazer login/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Voltar ao Painel/i)).not.toBeInTheDocument();

      // Certifica que textos de marketing, countdown e provas sociais foram 100% removidos
      expect(screen.queryByText(/4.200 infoprodutores/i)).not.toBeInTheDocument();
      expect(screen.queryByTestId('countdown-ribbon')).not.toBeInTheDocument();
      expect(screen.queryByText(/Roteiro de chat programado/i)).not.toBeInTheDocument();
    });

    it('permite preencher nome, whatsapp e email, ativa o botão e envia todos os dados ao submeter', async () => {
      const mockJoin = vi.fn();
      let capturedBody = null;

      global.fetch = vi.fn().mockImplementation((url, options) => {
        if (url.includes('/register') && options?.method === 'POST') {
          capturedBody = JSON.parse(options.body);
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                id: 'lead-777',
                name: capturedBody.name,
                phone: capturedBody.phone,
                email: capturedBody.email,
              }),
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      });

      renderWithToast(
        <WebinarLandingPage
          slug="reuniao-mentoria"
          initialData={{
            title: 'Mentoria Ao Vivo',
            transmissionType: 'live_meeting',
          }}
          onJoinLive={mockJoin}
        />
      );

      const nameInput = screen.getByTestId('meet-name-input');
      const phoneInput = screen.getByTestId('meet-phone-input');
      const emailInput = screen.getByTestId('meet-email-input');
      const submitBtn = screen.getByTestId('meet-submit-btn');

      // Inicialmente desabilitado
      expect(submitBtn).toBeDisabled();

      // Preenche nome
      fireEvent.change(nameInput, { target: { value: 'Aryaraj Fernandes' } });
      expect(screen.getByTestId('meet-char-counter')).toHaveTextContent('17/60');
      expect(submitBtn).toBeDisabled();

      // Preenche whatsapp
      fireEvent.change(phoneInput, { target: { value: '11988887777' } });
      expect(submitBtn).toBeDisabled();

      // Preenche email válido -> botão habilita
      fireEvent.change(emailInput, { target: { value: 'aryaraj@gmail.com' } });
      expect(submitBtn).not.toBeDisabled();

      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(capturedBody).toEqual(
          expect.objectContaining({
            name: 'Aryaraj Fernandes',
            phone: '+55 11988887777',
            email: 'aryaraj@gmail.com',
          })
        );
        expect(mockJoin).toHaveBeenCalledWith(
          expect.objectContaining({
            slug: 'reuniao-mentoria',
            userName: 'Aryaraj Fernandes',
            email: 'aryaraj@gmail.com',
            phone: '+55 11988887777',
          })
        );
      });
    });

    it('permite solicitar permissão e alternar controles de microfone e câmera', async () => {
      renderWithToast(
        <WebinarLandingPage
          slug="reuniao-mentoria"
          initialData={{
            title: 'Mentoria Ao Vivo',
            transmissionType: 'live_meeting',
          }}
        />
      );

      // Inicialmente exibe o prompt para ativar câmera e microfone
      expect(screen.getByTestId('meet-permission-prompt')).toBeInTheDocument();
      const allowBtn = screen.getByTestId('btn-allow-permissions');
      fireEvent.click(allowBtn);

      // Alterna microfone
      const micBtn = screen.getByTestId('btn-meet-mic');
      fireEvent.click(micBtn);
      expect(micBtn).toHaveAttribute('aria-label', 'Microfone');

      // Alterna câmera
      const camBtn = screen.getByTestId('btn-meet-camera');
      fireEvent.click(camBtn);
      expect(camBtn).toHaveAttribute('aria-label', 'Câmera');
    });

    it('permite alternar o supressor inteligente de ruído pelo botão da estrelinha', () => {
      renderWithToast(
        <WebinarLandingPage
          slug="reuniao-mentoria"
          initialData={{
            title: 'Mentoria Ao Vivo',
            transmissionType: 'live_meeting',
          }}
        />
      );

      const sparkleBtn = screen.getByTestId('btn-meet-noise-suppression');
      expect(sparkleBtn).toBeInTheDocument();
      // Supressor ativado por padrão
      expect(sparkleBtn).toHaveClass('noise-active');

      // Clica para desativar
      fireEvent.click(sparkleBtn);
      expect(sparkleBtn).not.toHaveClass('noise-active');

      // Clica para reativar
      fireEvent.click(sparkleBtn);
      expect(sparkleBtn).toHaveClass('noise-active');

      // Alterna o desfoque de fundo da câmera (Background Blur estilo Google Meet)
      const blurBtn = screen.getByTestId('btn-meet-bg-blur');
      expect(blurBtn).toBeInTheDocument();
      expect(screen.queryByTestId('badge-bg-blur-active')).not.toBeInTheDocument();
      fireEvent.click(blurBtn);
      expect(blurBtn).toHaveClass('noise-active');
      expect(screen.getByTestId('badge-bg-blur-active')).toHaveTextContent('Fundo desfocado');
    });

    it('permite abrir os menus e selecionar dispositivos reais de microfone, alto-falante e câmera', async () => {
      // Mock do fetch para manter tipo live_meeting
      global.fetch = vi.fn().mockImplementation((url) => {
        if (url.includes('/landing')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                title: 'Mentoria Ao Vivo',
                transmission_type: 'live_meeting',
                duration_seconds: 3600,
              }),
          });
        }
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      });

      // Mock de enumerateDevices com dispositivos reais conectados
      const mockDevices = [
        { deviceId: 'mic-1', kind: 'audioinput', label: 'Microfone HyperX QuadCast' },
        { deviceId: 'mic-2', kind: 'audioinput', label: 'Microfone Realtek Integrado' },
        { deviceId: 'spk-1', kind: 'audiooutput', label: 'Fone de Ouvido Bluetooth (JBL)' },
        { deviceId: 'cam-1', kind: 'videoinput', label: 'Logitech C920 HD Pro Webcam' },
        { deviceId: 'cam-2', kind: 'videoinput', label: 'Câmera Integrada do Notebook' },
      ];

      if (!navigator.mediaDevices) {
        Object.defineProperty(navigator, 'mediaDevices', {
          value: {},
          writable: true,
          configurable: true,
        });
      }
      navigator.mediaDevices.enumerateDevices = vi.fn().mockResolvedValue(mockDevices);

      renderWithToast(
        <WebinarLandingPage
          slug="reuniao-mentoria"
          initialData={{
            title: 'Mentoria Ao Vivo',
            transmissionType: 'live_meeting',
          }}
        />
      );

      expect(screen.getByTestId('meet-device-selectors')).toBeInTheDocument();

      // 1. Abrir seletor de Microfone e escolher outro
      const micPill = screen.getByTestId('btn-select-mic');
      fireEvent.click(micPill);

      await waitFor(() => {
        expect(screen.getByTestId('menu-mic-devices')).toBeInTheDocument();
        expect(screen.getByText('Microfone HyperX QuadCast')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Microfone Realtek Integrado'));
      expect(screen.queryByTestId('menu-mic-devices')).not.toBeInTheDocument();

      // 2. Abrir seletor de Alto-falantes e escolher
      const speakerPill = screen.getByTestId('btn-select-speaker');
      fireEvent.click(speakerPill);

      await waitFor(() => {
        expect(screen.getByTestId('menu-speaker-devices')).toBeInTheDocument();
        expect(screen.getByText('Fone de Ouvido Bluetooth (JBL)')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Fone de Ouvido Bluetooth (JBL)'));
      expect(screen.queryByTestId('menu-speaker-devices')).not.toBeInTheDocument();

      // 3. Abrir seletor de Câmera e escolher
      const camPill = screen.getByTestId('btn-select-camera');
      fireEvent.click(camPill);

      await waitFor(() => {
        expect(screen.getByTestId('menu-camera-devices')).toBeInTheDocument();
        expect(screen.getByText('Logitech C920 HD Pro Webcam')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Câmera Integrada do Notebook'));
      expect(screen.queryByTestId('menu-camera-devices')).not.toBeInTheDocument();
    });

    it('não deve renderizar botão de voltar ao painel mesmo se onBack for passado', () => {
      const handleBackMock = vi.fn();
      renderWithToast(
        <WebinarLandingPage
          slug="reuniao-mentoria"
          initialData={{
            title: 'Mentoria Ao Vivo',
            transmissionType: 'live_meeting',
          }}
          onBack={handleBackMock}
        />
      );

      expect(screen.queryByTestId('meet-back-btn')).not.toBeInTheDocument();
      expect(screen.queryByText(/Voltar ao Painel/i)).not.toBeInTheDocument();
    });
  });
});
