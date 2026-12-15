import React, { useState, useContext } from 'react';
import { Clock, Copy, Plus, Trash2, BarChart2, ExternalLink } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';
import ReactionBurstsSection from './ReactionBurstsSection';
import StickyAnnouncementSection from './StickyAnnouncementSection';
import SessionAccessRulesSection from './SessionAccessRulesSection';
import HandoutsSection from './HandoutsSection';

function formatMmSs(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function WebinarEngagementReplayTab({
  webinarId,
  slug,
  isMeeting = false,
  videoTranscript = [],
  replayEnabled = false,
  replayExpiresAt = '',
  engagementConfig = null,
  onChangeReplayEnabled,
  onChangeReplayExpiresAt,
  onChangeEngagementConfig,
}) {
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };
  const cfg = engagementConfig || { polls: [], handouts: [], reaction_bursts: [], floating_reactions_enabled: true, show_reaction_names: true };
  const polls = Array.isArray(cfg.polls) ? cfg.polls : [];
  const handouts = Array.isArray(cfg.handouts) ? cfg.handouts : [];
  const reactionBursts = Array.isArray(cfg.reaction_bursts) ? cfg.reaction_bursts : [];
  const postRedirect = cfg.post_webinar_redirect || { enabled: false, url: '', delay_seconds: 5, message: '' };
  const reactionsEnabled = cfg.floating_reactions_enabled !== false;
  const showReactionNames = cfg.show_reaction_names !== false;

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');
  const [pollMin, setPollMin] = useState('5');
  const [pollSec, setPollSec] = useState('0');

  const updateConfig = (patch) => {
    if (onChangeEngagementConfig) {
      onChangeEngagementConfig({ ...cfg, ...patch });
    }
  };

  const handleCopyReplayLink = async () => {
    const replayUrl = `${window.location.origin}/replay?slug=${slug || 'seu-webinar'}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(replayUrl);
      }
      addToast('Link da Sala de Replay copiado!', 'success');
    } catch {
      addToast(`Link do Replay: ${replayUrl}`, 'info');
    }
  };

  const handleAddPoll = () => {
    const question = pollQuestion.trim();
    const rawOpts = pollOptionsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!question || rawOpts.length < 2) {
      addToast('Informe uma pergunta e pelo menos 2 opções separadas por vírgula ou linha.', 'error');
      return;
    }
    const offsetSeconds = Math.max(0, (parseInt(pollMin, 10) || 0) * 60 + Math.min(59, parseInt(pollSec, 10) || 0));
    const newPoll = {
      id: `poll-${Date.now()}`,
      question,
      offset_seconds: offsetSeconds,
      options: rawOpts.map((label, idx) => ({ id: `opt-${idx + 1}`, label, votes: 0 })),
    };
    updateConfig({ polls: [...polls, newPoll].sort((a, b) => a.offset_seconds - b.offset_seconds) });
    setPollQuestion('');
    setPollOptionsText('');
    addToast('Enquete adicionada! Clique em Salvar/Atualizar Webinar para gravar.', 'success');
  };

  const handleRemovePoll = (pollId) => {
    updateConfig({ polls: polls.filter((p) => p.id !== pollId) });
  };

  return (
    <div data-testid="pane-engagement-replay" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Seção 1: Sala de Replay */}
      <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={17} style={{ color: '#4f46e5' }} />
            <strong style={{ fontSize: '14px', color: '#0f172a' }}>Sala de Replay com Expiração</strong>
          </div>
          {replayEnabled && slug && (
            <button
              type="button"
              onClick={handleCopyReplayLink}
              data-testid="btn-copy-replay-link"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #c7d2fe', background: '#eef2ff', color: '#4338ca', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
            >
              <Copy size={13} /> Copiar Link do Replay
            </button>
          )}
        </div>

        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(replayEnabled)}
            onChange={(e) => onChangeReplayEnabled && onChangeReplayEnabled(e.target.checked)}
            data-testid="checkbox-replay-enabled"
          />
          <span>Ativar Sala de Replay para quem perdeu a live ou quer rever a oferta</span>
        </label>

        {replayEnabled && (
          <div className="form-group" style={{ maxWidth: '300px' }}>
            <label className="input-label">Data/Hora de Expiração (opcional)</label>
            <input
              type="datetime-local"
              className="text-input"
              value={replayExpiresAt || ''}
              onChange={(e) => onChangeReplayExpiresAt && onChangeReplayExpiresAt(e.target.value)}
              autoComplete="off"
              data-testid="input-replay-expires-at"
            />
          </div>
        )}
      </div>

      {/* Seção 1.5: Redirecionamento Automático Pós-Live */}
      <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ExternalLink size={17} style={{ color: '#4f46e5' }} />
          <strong style={{ fontSize: '14px', color: '#0f172a' }}>Redirecionamento Automático Pós-Live</strong>
        </div>

        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(postRedirect.enabled)}
            onChange={(e) => updateConfig({ post_webinar_redirect: { ...postRedirect, enabled: e.target.checked } })}
            data-testid="checkbox-post-redirect-enabled"
          />
          <span>Ao encerrar o vídeo, redirecionar o espectador automaticamente para uma página (checkout, bônus ou WhatsApp)</span>
        </label>

        {postRedirect.enabled && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px', gap: '10px', alignItems: 'end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">URL de destino (https://...)</label>
              <input
                type="url"
                name="post_webinar_redirect_url"
                className="text-input"
                placeholder="https://pay.hotmart.com/... ou https://wa.me/..."
                value={postRedirect.url || ''}
                onChange={(e) => updateConfig({ post_webinar_redirect: { ...postRedirect, url: e.target.value } })}
                autoComplete="off"
                data-testid="input-post-redirect-url"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Espera (segundos)</label>
              <input
                type="number"
                min="0"
                max="60"
                className="text-input"
                value={postRedirect.delay_seconds ?? 5}
                onChange={(e) => updateConfig({ post_webinar_redirect: { ...postRedirect, delay_seconds: Math.max(0, Math.min(60, parseInt(e.target.value, 10) || 0)) } })}
                data-testid="input-post-redirect-delay"
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
              <label className="input-label">Mensagem exibida antes de redirecionar (opcional)</label>
              <input
                type="text"
                name="post_webinar_redirect_message"
                className="text-input"
                placeholder="A transmissão foi encerrada! Redirecionando você agora..."
                value={postRedirect.message || ''}
                onChange={(e) => updateConfig({ post_webinar_redirect: { ...postRedirect, message: e.target.value } })}
                autoComplete="off"
                data-testid="input-post-redirect-message"
              />
            </div>
          </div>
        )}
      </div>

      {/* Seção 1.8: Anúncio Fixado no Topo do Chat */}
      <StickyAnnouncementSection
        stickyAnnouncement={cfg.sticky_announcement}
        onChange={(nextSticky) => updateConfig({ sticky_announcement: nextSticky })}
      />

      {/* Seção 1.9: Bloqueio de Reentrada & Controle por Sessão */}
      <SessionAccessRulesSection
        rules={cfg.session_access_rules}
        onChange={(nextRules) => updateConfig({ session_access_rules: nextRules })}
      />

      {/* Seção 2: Enquetes Interativas */}
      <div style={{ padding: '16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart2 size={17} style={{ color: '#4f46e5' }} />
          <strong style={{ fontSize: '14px', color: '#0f172a' }}>Enquetes Interativas na Sala (Polls)</strong>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 150px auto', gap: '8px', alignItems: 'center' }}>
          <input
            type="text"
            className="text-input"
            placeholder="Pergunta da enquete"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            autoComplete="off"
            data-testid="input-poll-question"
          />
          <input
            type="text"
            className="text-input"
            placeholder="Opções separadas por vírgula (Sim, Não)"
            value={pollOptionsText}
            onChange={(e) => setPollOptionsText(e.target.value)}
            autoComplete="off"
            data-testid="input-poll-options"
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <input type="number" min="0" max="360" className="time-input" value={pollMin} onChange={(e) => setPollMin(e.target.value)} data-testid="input-poll-min" />
            <span>:</span>
            <input type="number" min="0" max="59" className="time-input" value={pollSec} onChange={(e) => setPollSec(e.target.value)} data-testid="input-poll-sec" />
          </div>
          <button
            type="button"
            onClick={handleAddPoll}
            data-testid="btn-add-poll"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 13px', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
          >
            <Plus size={14} /> Adicionar
          </button>
        </div>
        {polls.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {polls.map((poll) => {
              const totalVotes = (poll.options || []).reduce((acc, o) => acc + Number(o.votes || 0), 0);
              return (
                <div key={poll.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '8px', background: '#ffffff', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '12.5px', color: '#0f172a' }}>
                    <strong>{formatMmSs(poll.offset_seconds)}</strong> · {poll.question} <span style={{ color: '#64748b' }}>({totalVotes} votos)</span>
                  </div>
                  <button type="button" onClick={() => handleRemovePoll(poll.id)} aria-label="Remover enquete" style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Seção 3: Materiais para Download (Handouts) & Reações */}
      <HandoutsSection
        isMeeting={isMeeting}
        handouts={handouts}
        reactionsEnabled={reactionsEnabled}
        showReactionNames={showReactionNames}
        onChangeHandouts={(nextHandouts) => updateConfig({ handouts: nextHandouts })}
        onChangeReactionsEnabled={(val) => updateConfig({ floating_reactions_enabled: val })}
        onChangeShowReactionNames={(val) => updateConfig({ show_reaction_names: val })}
      />

      {!isMeeting && (
        <ReactionBurstsSection
          webinarId={webinarId}
          videoTranscript={videoTranscript}
          reactionBursts={reactionBursts}
          onChangeBursts={(nextBursts) => updateConfig({ reaction_bursts: nextBursts })}
        />
      )}
    </div>
  );
}
