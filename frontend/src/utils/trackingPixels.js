/**
 * Utilitário seguro de injeção e disparo de Pixels por etapa (Meta Pixel, GTM e TikTok Pixel).
 * Valida estritamente o formato de cada ID para evitar qualquer injeção/XSS.
 */

const META_PIXEL_RE = /^\d{5,25}$/;
const GTM_ID_RE = /^GTM-[A-Z0-9]{4,20}$/i;
const TIKTOK_PIXEL_RE = /^[A-Z0-9]{6,32}$/i;

export const STAGE_EVENT_MAP = {
  landing_view: {
    meta: { method: 'track', name: 'PageView' },
    tiktok: 'PageView',
    gtm: 'webinar_landing_view',
  },
  lead_registered: {
    meta: { method: 'track', name: 'Lead' },
    tiktok: 'CompleteRegistration',
    gtm: 'webinar_lead_registered',
  },
  entered_room: {
    meta: { method: 'track', name: 'ViewContent' },
    tiktok: 'ViewContent',
    gtm: 'webinar_entered_room',
  },
  saw_offer: {
    meta: { method: 'trackCustom', name: 'WebinarOfferViewed' },
    tiktok: 'AddToCart',
    gtm: 'webinar_saw_offer',
  },
  clicked_offer: {
    meta: { method: 'track', name: 'InitiateCheckout' },
    tiktok: 'InitiateCheckout',
    gtm: 'webinar_clicked_offer',
  },
  clicked_whatsapp: {
    meta: { method: 'track', name: 'Contact' },
    tiktok: 'Contact',
    gtm: 'webinar_clicked_whatsapp',
  },
};

export function sanitizeTrackingPixels(raw) {
  if (!raw || typeof raw !== 'object') {
    return { meta_pixel_id: '', gtm_id: '', tiktok_pixel_id: '' };
  }
  const metaRaw = String(raw.meta_pixel_id || '').trim();
  const gtmRaw = String(raw.gtm_id || '').trim().toUpperCase();
  const tiktokRaw = String(raw.tiktok_pixel_id || '').trim().toUpperCase();

  return {
    meta_pixel_id: META_PIXEL_RE.test(metaRaw) ? metaRaw : '',
    gtm_id: GTM_ID_RE.test(gtmRaw) ? gtmRaw : '',
    tiktok_pixel_id: TIKTOK_PIXEL_RE.test(tiktokRaw) ? tiktokRaw : '',
  };
}

function appendScriptOnce(attrName, attrValue, src) {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`script[${attrName}="${attrValue}"]`)) return;
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  script.setAttribute(attrName, attrValue);
  document.head.appendChild(script);
}

export function initTrackingPixels(rawConfig) {
  if (typeof window === 'undefined') return;
  const cfg = sanitizeTrackingPixels(rawConfig);

  // 1. Meta Pixel
  if (cfg.meta_pixel_id) {
    if (!window.fbq) {
      const fbqFn = function fbq(...args) {
        if (fbqFn.callMethod) fbqFn.callMethod(...args);
        else fbqFn.queue.push(args);
      };
      fbqFn.push = fbqFn;
      fbqFn.loaded = true;
      fbqFn.version = '2.0';
      fbqFn.queue = [];
      window.fbq = fbqFn;
      window._fbq = fbqFn;
    }
    appendScriptOnce('data-meta-pixel', cfg.meta_pixel_id, 'https://connect.facebook.net/en_US/fbevents.js');
    if (!window.__liveflowMetaInitialized) window.__liveflowMetaInitialized = new Set();
    if (!window.__liveflowMetaInitialized.has(cfg.meta_pixel_id)) {
      window.__liveflowMetaInitialized.add(cfg.meta_pixel_id);
      window.fbq('init', cfg.meta_pixel_id);
    }
  }

  // 2. Google Tag Manager
  if (cfg.gtm_id) {
    window.dataLayer = window.dataLayer || [];
    if (!window.__liveflowGtmInitialized) window.__liveflowGtmInitialized = new Set();
    if (!window.__liveflowGtmInitialized.has(cfg.gtm_id)) {
      window.__liveflowGtmInitialized.add(cfg.gtm_id);
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    }
    appendScriptOnce('data-gtm-id', cfg.gtm_id, `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cfg.gtm_id)}`);
  }

  // 3. TikTok Pixel
  if (cfg.tiktok_pixel_id) {
    if (!window.ttq) {
      const queue = [];
      window.ttq = {
        _q: queue,
        load: (id) => queue.push(['load', id]),
        page: () => queue.push(['page']),
        track: (name, data) => queue.push(['track', name, data]),
      };
    }
    appendScriptOnce('data-tiktok-pixel', cfg.tiktok_pixel_id, `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(cfg.tiktok_pixel_id)}&lib=ttq`);
    if (!window.__liveflowTiktokInitialized) window.__liveflowTiktokInitialized = new Set();
    if (!window.__liveflowTiktokInitialized.has(cfg.tiktok_pixel_id)) {
      window.__liveflowTiktokInitialized.add(cfg.tiktok_pixel_id);
      if (typeof window.ttq.load === 'function') window.ttq.load(cfg.tiktok_pixel_id);
    }
  }
}

export function trackWebinarStageEvent(rawConfig, stage, params = {}) {
  if (typeof window === 'undefined') return;
  const mapping = STAGE_EVENT_MAP[stage];
  if (!mapping) return;

  const cfg = sanitizeTrackingPixels(rawConfig);
  if (!cfg.meta_pixel_id && !cfg.gtm_id && !cfg.tiktok_pixel_id) return;

  initTrackingPixels(cfg);

  const eventData = {
    content_category: 'webinar',
    ...params,
  };

  if (cfg.meta_pixel_id && typeof window.fbq === 'function') {
    window.fbq(mapping.meta.method, mapping.meta.name, eventData);
  }

  if (cfg.gtm_id) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: mapping.gtm,
      webinar_stage: stage,
      ...eventData,
    });
  }

  if (cfg.tiktok_pixel_id && window.ttq) {
    if (mapping.tiktok === 'PageView' && typeof window.ttq.page === 'function') {
      window.ttq.page();
    } else if (typeof window.ttq.track === 'function') {
      window.ttq.track(mapping.tiktok, eventData);
    }
  }
}
