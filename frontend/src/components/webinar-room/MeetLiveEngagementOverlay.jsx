import React, { useState } from 'react';
import { BarChart2, FileDown, Download, CheckCircle2 } from 'lucide-react';

function isSafeUrl(url) {
  const cleaned = String(url || '').trim();
  return /^https?:\/\/.+/i.test(cleaned) || cleaned.startsWith('/api/');
}

export default function MeetLiveEngagementOverlay({
  slug,
  engagementConfig = null,
  liveActivePoll = null,
  liveReleasedHandoutIds = [],
}) {
  const [votedMap, setVotedMap] = useState({});
  const [livePollData, setLivePollData] = useState({});
  const [voting, setVoting] = useState(false);

  const handouts = Array.isArray(engagementConfig?.handouts) ? engagementConfig.handouts : [];
  const visibleHandouts = handouts.filter(
    (h) => isSafeUrl(h.url) && (Boolean(h.release_on_start) || liveReleasedHandoutIds.includes(h.id))
  );

  if (!liveActivePoll && visibleHandouts.length === 0) return null;

  const poll = liveActivePoll ? (livePollData[liveActivePoll.id] || liveActivePoll) : null;
  const userChoice = poll ? votedMap[poll.id] : null;
  const totalVotes = poll ? (poll.options || []).reduce((acc, o) => acc + Number(o.votes || 0), 0) : 0;

  const handleVote = async (pollId, optionId) => {
    if (voting || votedMap[pollId]) return;
    setVoting(true);
    try {
      const res = await fetch(`/api/v1/webinars/public/${slug}/polls/${pollId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ option_id: optionId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.poll) setLivePollData((prev) => ({ ...prev, [pollId]: data.poll }));
      }
      setVotedMap((prev) => ({ ...prev, [pollId]: optionId }));
    } catch {
      setVotedMap((prev) => ({ ...prev, [pollId]: optionId }));
    } finally {
      setVoting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '0 16px 8px' }}>
      {poll && (
        <div
          data-testid={`live-meet-poll-${poll.id}`}
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 27, 75, 0.92))',
            border: '1px solid rgba(129, 140, 248, 0.5)',
            color: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '8px' }}>
            <BarChart2 size={15} color="#818cf8" />
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#a5b4fc' }}>Enquete ao Vivo</span>
          </div>
          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px' }}>{poll.question}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {(poll.options || []).map((opt) => {
              const votes = Number(opt.votes || 0);
              const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
              const isSelected = userChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(userChoice) || voting}
                  onClick={() => handleVote(poll.id, opt.id)}
                  data-testid={`live-poll-option-${opt.id}`}
                  style={{
                    flex: '1 1 160px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: isSelected ? '1px solid #818cf8' : '1px solid rgba(148, 163, 184, 0.3)',
                    background: isSelected ? 'rgba(99, 102, 241, 0.25)' : 'rgba(30, 41, 59, 0.85)',
                    color: '#f8fafc',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: userChoice ? 'default' : 'pointer',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    {isSelected && <CheckCircle2 size={13} color="#a5b4fc" />}
                    {opt.label}
                  </span>
                  {userChoice && <span style={{ fontSize: '11.5px', color: '#c7d2fe' }}>{pct}% ({votes})</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {visibleHandouts.length > 0 && (
        <div
          data-testid="live-meet-handouts-card"
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(30, 27, 75, 0.94), rgba(15, 23, 42, 0.95))',
            border: '1px solid rgba(129, 140, 248, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <FileDown size={15} color="#818cf8" />
            <strong style={{ fontSize: '13px', color: '#ffffff' }}>Material Complementar da Aula</strong>
            <span style={{ padding: '2px 8px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.2)', border: '1px solid rgba(52, 211, 153, 0.4)', color: '#6ee7b7', fontSize: '10.5px', fontWeight: 700 }}>
              Disponível para download
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {visibleHandouts.map((h) => (
              <a
                key={h.id}
                href={h.url}
                target="_blank"
                rel="noopener noreferrer"
                download
                data-testid={`live-handout-download-${h.id}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 12px',
                  borderRadius: '9px',
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(129, 140, 248, 0.35)',
                  color: '#f8fafc',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                <span>{h.title}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 9px', borderRadius: '6px', background: '#4f46e5', color: '#ffffff', fontSize: '11.5px', fontWeight: 700 }}>
                  <Download size={12} /> Baixar agora
                </span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
