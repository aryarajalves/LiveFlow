import React, { useState, useEffect, useRef } from 'react';
import { Smile } from 'lucide-react';

export const MEET_REACTION_EMOJIS = ['💖', '👍', '🎉', '👏', '😂', '😮', '😢', '🤔', '👎'];

/**
 * Botão e barra flutuante de reações ao vivo estilo Google Meet.
 */
export default function MeetReactionsPicker({ onSendReaction }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutsideClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  return (
    <div ref={wrapRef} className="meet-reactions-anchor" style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className={`meet-dock-btn ${open ? 'is-active-feature' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        data-testid="btn-meet-reactions"
        title="Enviar uma reação"
        aria-label="Enviar uma reação"
      >
        <Smile size={19} />
      </button>

      {open && (
        <div className="meet-reactions-bar" data-testid="meet-reactions-bar" role="toolbar" aria-label="Reações da reunião">
          {MEET_REACTION_EMOJIS.map((emoji, index) => (
            <button
              key={emoji}
              type="button"
              className="meet-reaction-emoji-btn"
              data-testid={`btn-reaction-${index}`}
              onClick={() => onSendReaction && onSendReaction(emoji)}
              title={`Reagir com ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
