import { useEffect, useRef, useCallback } from 'react';
import { initTrackingPixels, trackWebinarStageEvent } from '../../utils/trackingPixels';

export default function useWebinarTrackingPixels({
  pixelsConfig,
  slug,
  title,
  currentTime = 0,
  offerTriggerTime = null,
}) {
  const firedStagesRef = useRef(new Set());

  const fireOnce = useCallback(
    (stage, extra = {}) => {
      if (!pixelsConfig) return;
      if (firedStagesRef.current.has(stage)) return;
      firedStagesRef.current.add(stage);
      trackWebinarStageEvent(pixelsConfig, stage, {
        webinar_slug: slug || '',
        content_name: title || '',
        ...extra,
      });
    },
    [pixelsConfig, slug, title]
  );

  useEffect(() => {
    if (!pixelsConfig) return;
    initTrackingPixels(pixelsConfig);
    fireOnce('entered_room');
  }, [pixelsConfig, fireOnce]);

  useEffect(() => {
    if (!pixelsConfig) return;
    if (offerTriggerTime === null || offerTriggerTime === undefined) return;
    if (Number(currentTime || 0) >= Number(offerTriggerTime)) {
      fireOnce('saw_offer');
    }
  }, [pixelsConfig, currentTime, offerTriggerTime, fireOnce]);

  const trackOfferClick = useCallback(() => fireOnce('clicked_offer'), [fireOnce]);
  const trackWhatsappClick = useCallback(() => fireOnce('clicked_whatsapp'), [fireOnce]);

  return { trackOfferClick, trackWhatsappClick };
}
