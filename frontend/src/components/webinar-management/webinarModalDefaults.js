import { DEFAULT_LANDING_CONFIG } from './WebinarLandingEditor';

export const DEFAULT_WEBINAR_FORM = {
  title: '',
  slug: '',
  transmissionType: 'recorded',
  meetUrl: '',
  scheduleType: 'just_in_time',
  logoUrl: '',
  landingPageConfig: DEFAULT_LANDING_CONFIG,
  videoUrl: 'https://cdn.plyr.io/static/demo/View_From_A_Blue_Moon_Trailer-576p.mp4',
  durationMinutes: 45,
  baseViewers: 380,
  status: 'active',
  scriptedMessages: [
    { id: 'sc-1', offset: 5, author: 'Lucas Andrade', text: 'Boa noite a todos!' },
    { id: 'sc-2', offset: 12, author: 'Equipe de Suporte', text: 'Sejam bem-vindos!', isModerator: true },
  ],
  offer: {
    triggerTime: 600,
    title: 'Acesso VIP: Método LiveFlow Pro',
    description: 'Desconto especial.',
    originalPrice: 'R$ 997,00',
    promoPrice: '12x de R$ 49,90 ou R$ 497 à vista',
    buttonText: 'QUERO GARANTIR MINHA VAGA',
    checkoutUrl: 'https://pay.hotmart.com/demo',
    durationSeconds: 600,
    initialSpots: 12,
  },
};
