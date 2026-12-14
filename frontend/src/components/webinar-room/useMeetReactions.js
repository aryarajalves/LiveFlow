import { useState, useRef, useEffect, useCallback } from 'react';

const REACTION_TTL_MS = 3000;

/**
 * Gerencia as reações flutuantes ativas por participante (tile) durante a chamada.
 */
export default function useMeetReactions() {
  const [tileReactions, setTileReactions] = useState({});
  const timersRef = useRef([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const pushReaction = useCallback((targetPeerId, emoji) => {
    if (!targetPeerId || !emoji) return;
    const reactionId = `react-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const offsetX = 16 + Math.floor(Math.random() * 60);

    setTileReactions((prev) => ({
      ...prev,
      [targetPeerId]: [...(prev[targetPeerId] || []), { id: reactionId, emoji, offsetX }],
    }));

    const timerId = setTimeout(() => {
      setTileReactions((prev) => {
        const current = prev[targetPeerId];
        if (!current) return prev;
        const nextList = current.filter((item) => item.id !== reactionId);
        if (nextList.length === 0) {
          const { [targetPeerId]: _, ...rest } = prev;
          return rest;
        }
        return { ...prev, [targetPeerId]: nextList };
      });
    }, REACTION_TTL_MS);

    timersRef.current.push(timerId);
  }, []);

  return { tileReactions, pushReaction };
}
