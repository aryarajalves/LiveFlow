import React, { useState, useEffect } from 'react';
import { Users } from 'lucide-react';

export default function WebinarViewersCounter({ baseCount = 384, isActive = true }) {
  const [viewers, setViewers] = useState(baseCount);

  useEffect(() => {
    if (!isActive) return;

    // Simula flutuações orgânicas na audiência (ex: +3, -2, +5)
    const interval = setInterval(() => {
      setViewers((prev) => {
        const delta = Math.floor(Math.random() * 9) - 4; // Variação entre -4 e +4
        const next = prev + delta;
        // Evita cair abaixo de 20 ou subir absurdamente sem controle
        return Math.max(25, next);
      });
    }, 4500);

    return () => clearInterval(interval);
  }, [isActive]);

  return (
    <div className="webinar-viewers-badge" data-testid="webinar-viewers-counter">
      <span className="live-pulsing-dot" aria-hidden="true" />
      <span className="live-tag">AO VIVO</span>
      <div className="viewers-count">
        <Users size={14} className="viewers-icon" />
        <span>{viewers.toLocaleString('pt-BR')} assistindo</span>
      </div>
    </div>
  );
}
