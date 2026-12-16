import React, { useState, useEffect, useRef } from 'react';
import { BarChart2, FileDown, X } from 'lucide-react';

const REACTION_EMOJIS = ['❤️', '👏', '🔥', '🎉'];
const FALLBACK_NAMES = [
  'Mariana', 'Lucas', 'Camila', 'Rafael', 'Juliana', 'Bruno',
  'Fernanda', 'Gustavo', 'Patricia', 'Rodrigo', 'Aline', 'Thiago',
];

function extractFirstName(fullName) {
  const clean = String(fullName || '').trim();
  if (!clean) return '';
  return clean.split(/\s+/)[0].slice(0, 18);
}

export default function WebinarEngagementOverlay({
  slug,
  engagementConfig,
  currentTime = 0,
  userName = '',
  scriptedMessages = [],
}) {
  const cfg = engagementConfig || {};
  const polls = Array.isArray(cfg.polls) ? cfg.polls : [];
  const handouts = Array.isArray(cfg.handouts) ? cfg.handouts : [];
  const reactionBursts = Array.isArray(cfg.reaction_bursts) ? cfg.reaction_bursts : [];
  const reactionsEnabled = cfg.floating_reactions_enabled !== false;
  const showReactionNames = cfg.show_reaction_names !== false;

  const [dismissedPolls, setDismissedPolls] = useState({});
  const [votedPolls, setVotedPolls] = useState({});
  const [pollUpdates, setPollUpdates] = useState({});
  const [floatingItems, setFloatingItems] = useState([]);

  const triggeredBurstsRef = useRef({});
  const timersRef = useRef([]);

  useEffect(() => () => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  }, []);

  const spawnFloatingReaction = (emoji, authorName = '') => {
    const id = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const firstName = showReactionNames ? extractFirstName(authorName) : '';
    const rightPct = 4 + Math.floor(Math.random() * 68);
    setFloatingItems((prev) => [...prev.slice(-28), { id, emoji, author: firstName, rightPct }]);
    const rmTimer = setTimeout(() => {
      setFloatingItems((prev) => prev.filter((item) => item.id !== id));
    }, 2400);
    timersRef.current.push(rmTimer);
  };

  // Dispara automaticamente chuvas de palmas/reações na minutagem configurada
  useEffect(() => {
    if (!reactionBursts.length) return;
    const pool = (Array.isArray(scriptedMessages) ? scriptedMessages : [])
      .filter((m) => m && !m.isModerator && m.author)
      .map((m) => extractFirstName(m.author))
      .filter(Boolean);
    const namesPool = pool.length > 0 ? pool : FALLBACK_NAMES;

    reactionBursts.forEach((burst) => {
      if (!burst || !burst.id) return;
      const offset = Number(burst.offset_seconds || 0);
      if (Number(currentTime) < offset || triggeredBurstsRef.current[burst.id]) return;

      triggeredBurstsRef.current[burst.id] = true;
      const countMap = { low: 8, medium: 16, high: 26 };
      const count = countMap[burst.intensity] || 16;
      const durationMs = Math.max(2000, Math.min(10000, Number(burst.duration_seconds || 5) * 1000));

      for (let i = 0; i < count; i += 1) {
        const delay = Math.round((i / Math.max(1, count - 1)) * durationMs * 0.85);
        const emoji = burst.emoji === 'mixed'
          ? REACTION_EMOJIS[i % REACTION_EMOJIS.length]
          : (burst.emoji || '👏');
        const actor = namesPool[(i * 7 + offset) % namesPool.length];
        const t = setTimeout(() => spawnFloatingReaction(emoji, actor), delay);
        timersRef.current.push(t);
      }
    });
  }, [currentTime, reactionBursts, scriptedMessages, showReactionNames]);

  const activePollRaw = polls.find(
    (p) => p && Number(currentTime) >= Number(p.offset_seconds || 0) && !dismissedPolls[p.id]
  );
  const activePoll = activePollRaw ? (pollUpdates[activePollRaw.id] || activePollRaw) : null;
  const visibleHandouts = handouts.filter(
    (h) => h && Number(currentTime) >= Number(h.offset_seconds || 0) && (/^https?:\/\//i.test(h.url || '') || String(h.url || '').startsWith('/api/v1/webinars/public/handouts/'))
  );

  const handleVote = async (pollId, optionId) => {
    if (votedPolls[pollId] || !slug) return;
    setVotedPolls((prev) => ({ ...prev, [pollId]: optionId }));
    try {
      const res = await fetch(`/api/v1/webinars/public/${slug}/polls/${pollId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ option_id: optionId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.poll) {
          setPollUpdates((prev) => ({ ...prev, [pollId]: data.poll }));
        }
      }
    } catch {
      // Silencia falha de rede mantendo o feedback local
    }
  };

  if (!activePoll && visibleHandouts.length === 0 && !reactionsEnabled && floatingItems.length === 0) return null;

  const totalVotes = activePoll
    ? (activePoll.options || []).reduce((acc, o) => acc + Number(o.votes || 0), 0)
    : 0;
  const userChoice = activePoll ? votedPolls[activePoll.id] : null;

  return (
    <div style={{ position: 'relative' }} data-testid="webinar-engagement-overlay">
      <style>{`
        @keyframes liveflowFloatUp {
          0% { transform: translateY(0) scale(0.85); opacity: 0; }
          15% { opacity: 1; transform: translateY(-18px) scale(1); }
          85% { opacity: 0.95; }
          100% { transform: translateY(-190px) translateX(-10px) scale(0.95); opacity: 0; }
        }
      `}</style>

      {/* Reações flutuantes com nome */}
      {floatingItems.length > 0 && (
        <div
          data-testid="floating-reactions-stage"
          style={{ position: 'absolute', right: '12px', bottom: '54px', width: '240px', height: '210px', pointerEvents: 'none', overflow: 'hidden', zIndex: 20 }}
        >
          {floatingItems.map((item) => (
            <span
              key={item.id}
              data-testid="floating-reaction-pill"
              style={{
                position: 'absolute',
                bottom: '6px',
                right: `${item.rightPct}%`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: item.author ? '4px 9px' : '3px 6px',
                borderRadius: '999px',
                background: 'rgba(15, 23, 42, 0.78)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#f8fafc',
                fontSize: item.author ? '12px' : '18px',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
                animation: 'liveflowFloatUp 2.3s ease-out forwards',
              }}
            >
              <span>{item.emoji}</span>
              {item.author && <span>{item.author}</span>}
            </span>
          ))}
        </div>
      )}

      {/* Bloco de Materiais Complementares (alta visibilidade) */}
      {visibleHandouts.length > 0 && (
        <div
          data-testid="handouts-spotlight-card"
          style={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            padding: '12px 14px',
            background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.96) 0%, rgba(49, 46, 129, 0.45) 100%)',
            border: '1px solid rgba(129, 140, 248, 0.55)',
            borderRadius: '12px',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.4)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            marginBottom: reactionsEnabled ? '10px' : 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#f8fafc', fontSize: '13.5px', fontWeight: 700 }}>
              <FileDown size={17} style={{ color: '#818cf8' }} />
              <span>Material Complementar da Aula</span>
            </div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.18)',
                border: '1px solid rgba(52, 211, 153, 0.45)',
                color: '#6ee7b7',
              }}
            >
              Disponível para download
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {visibleHandouts.map((h) => (
              <a
                key={h.id}
                href={h.url}
                target="_blank"
                rel="noopener noreferrer"
                download
                data-testid={`handout-download-${h.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  width: '100%',
                  maxWidth: '100%',
                  minWidth: 0,
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(129, 140, 248, 0.4)',
                  color: '#ffffff',
                  textDecoration: 'none',
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 160px' }}>
                  <span style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(79, 70, 229, 0.35)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: '#c7d2fe' }}>
                    <FileDown size={16} />
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#f8fafc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                    {h.title}
                  </span>
                </div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 13px',
                    borderRadius: '8px',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  <FileDown size={13} />
                  <span>Baixar agora</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Barra de reações */}
      {reactionsEnabled && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', padding: '10px 14px', background: 'rgba(15, 23, 42, 0.92)', border: '1px solid rgba(148, 163, 184, 0.22)', borderRadius: '10px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }} data-testid="floating-reactions-bar">
            <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 600 }}>Reagir:</span>
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => spawnFloatingReaction(emoji, userName)}
                data-testid={`btn-reaction-${emoji}`}
                style={{ background: 'rgba(255, 255, 255, 0.08)', border: '1px solid rgba(255, 255, 255, 0.14)', borderRadius: '999px', padding: '4px 9px', fontSize: '14px', cursor: 'pointer' }}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {activePoll && (
        <div data-testid={`active-poll-${activePoll.id}`} style={{ margin: '10px 14px 12px', padding: '12px 14px', borderRadius: '10px', background: '#1e293b', border: '1px solid #4f46e5', color: '#f8fafc' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 700 }}>
              <BarChart2 size={15} style={{ color: '#818cf8' }} />
              <span>{activePoll.question}</span>
            </div>
            <button type="button" onClick={() => setDismissedPolls((p) => ({ ...p, [activePoll.id]: true }))} aria-label="Fechar enquete" style={{ border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer' }}>
              <X size={14} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {(activePoll.options || []).map((opt) => {
              const votes = Number(opt.votes || 0);
              const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
              const isChosen = userChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(userChoice)}
                  onClick={() => handleVote(activePoll.id, opt.id)}
                  data-testid={`poll-option-${opt.id}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px', borderRadius: '8px', border: `1px solid ${isChosen ? '#818cf8' : '#334155'}`, background: isChosen ? 'rgba(79, 70, 229, 0.25)' : '#0f172a', color: '#f8fafc', fontSize: '12.5px', fontWeight: 600, cursor: userChoice ? 'default' : 'pointer' }}
                >
                  <span>{opt.label}</span>
                  {userChoice && <span style={{ color: '#a5b4fc' }}>{pct}% ({votes})</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
