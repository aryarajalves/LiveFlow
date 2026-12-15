import { describe, it, expect, beforeEach, vi } from 'vitest';
import { sanitizeTrackingPixels, trackWebinarStageEvent } from './trackingPixels';

describe('trackingPixels (Meta Pixel, GTM e TikTok Pixel)', () => {
  beforeEach(() => {
    delete window.fbq;
    delete window._fbq;
    delete window.dataLayer;
    delete window.ttq;
    delete window.__liveflowMetaInitialized;
    delete window.__liveflowGtmInitialized;
    delete window.__liveflowTiktokInitialized;
    document.head.innerHTML = '';
  });

  it('sanitiza estritamente os IDs e bloqueia strings inseguras (XSS)', () => {
    const clean = sanitizeTrackingPixels({
      meta_pixel_id: '123456789012345',
      gtm_id: 'gtm-abc1234',
      tiktok_pixel_id: 'c12345abcde',
    });
    expect(clean).toEqual({
      meta_pixel_id: '123456789012345',
      gtm_id: 'GTM-ABC1234',
      tiktok_pixel_id: 'C12345ABCDE',
    });

    const malicious = sanitizeTrackingPixels({
      meta_pixel_id: '<script>alert(1)</script>',
      gtm_id: 'javascript:alert(1)',
      tiktok_pixel_id: 'bad id with spaces!',
    });
    expect(malicious).toEqual({ meta_pixel_id: '', gtm_id: '', tiktok_pixel_id: '' });
  });

  it('dispara eventos distintos para Meta, GTM e TikTok nas etapas do funil sem duplicar scripts', () => {
    const cfg = {
      meta_pixel_id: '123456789012345',
      gtm_id: 'GTM-XYZ9999',
      tiktok_pixel_id: 'C99999ABCDE',
    };

    trackWebinarStageEvent(cfg, 'lead_registered', { webinar_slug: 'live-pro' });
    trackWebinarStageEvent(cfg, 'saw_offer', { webinar_slug: 'live-pro' });
    trackWebinarStageEvent(cfg, 'clicked_offer', { webinar_slug: 'live-pro' });

    // Scripts injetados apenas 1 vez cada
    expect(document.head.querySelectorAll('script[data-meta-pixel]').length).toBe(1);
    expect(document.head.querySelectorAll('script[data-gtm-id]').length).toBe(1);
    expect(document.head.querySelectorAll('script[data-tiktok-pixel]').length).toBe(1);

    // Meta Pixel queue recebeu init + Lead + WebinarOfferViewed + InitiateCheckout
    expect(window.fbq.queue.map((args) => [args[0], args[1]])).toEqual([
      ['init', '123456789012345'],
      ['track', 'Lead'],
      ['trackCustom', 'WebinarOfferViewed'],
      ['track', 'InitiateCheckout'],
    ]);

    // GTM dataLayer recebeu gtm.js + eventos das 3 etapas
    expect(window.dataLayer.map((e) => e.event)).toEqual([
      'gtm.js',
      'webinar_lead_registered',
      'webinar_saw_offer',
      'webinar_clicked_offer',
    ]);

    // TikTok queue recebeu load + CompleteRegistration + AddToCart + InitiateCheckout
    expect(window.ttq._q.map((args) => [args[0], args[1]])).toEqual([
      ['load', 'C99999ABCDE'],
      ['track', 'CompleteRegistration'],
      ['track', 'AddToCart'],
      ['track', 'InitiateCheckout'],
    ]);
  });
});
