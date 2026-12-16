import React, { useState, useEffect, useContext } from 'react';
import { Sparkles, X } from 'lucide-react';
import { ToastContext } from '../../context/ToastContext';
import VideoTranscribingModal from './VideoTranscribingModal';
import AiAudienceCountriesSection from './AiAudienceCountriesSection';

export default function AiChatScriptModal({
  isOpen,
  webinarId,
  videoTranscript = [],
  onApplyMessages,
  onClose,
}) {
  const { addToast } = useContext(ToastContext) || { addToast: () => {} };
  const [messageCount, setMessageCount] = useState(30);
  const [femalePercentage, setFemalePercentage] = useState(50);
  const [audienceCountries, setAudienceCountries] = useState([
    { country: 'Brasil', language: 'Português (BR)', percentage: 100 },
  ]);
  const [includeReplies, setIncludeReplies] = useState(true);
  const [presenterName, setPresenterName] = useState('');
  const [adminNames, setAdminNames] = useState('');
  const [referenceNames, setReferenceNames] = useState('');
  const [extraInstructions, setExtraInstructions] = useState('');
  const [mode, setMode] = useState('append'); // 'append' | 'replace'
  const [generating, setGenerating] = useState(false);
  const [generatingModalOpen, setGeneratingModalOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !generating) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, generating, onClose]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    const totalCountryPct = audienceCountries.reduce((acc, c) => acc + (Number(c.percentage) || 0), 0);
    if (totalCountryPct !== 100) {
      addToast('A soma das porcentagens dos países deve totalizar 100%.', 'error');
      return;
    }
    setGenerating(true);
    setGeneratingModalOpen(true);
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
      const res = await fetch('/api/v1/webinars/ai/generate-chat-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          webinar_id: webinarId || null,
          transcript: Array.isArray(videoTranscript) && videoTranscript.length > 0 ? videoTranscript : null,
          message_count: Number(messageCount) || 30,
          female_percentage: Number(femalePercentage),
          audience_countries: audienceCountries.map((c) => ({
            country: c.country,
            language: c.language,
            percentage: Number(c.percentage) || 0,
          })),
          include_replies: Boolean(includeReplies),
          presenter_name: presenterName,
          admin_names: adminNames,
          reference_names: referenceNames,
          extra_instructions: extraInstructions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Falha ao gerar roteiro com IA.');
      }
      onApplyMessages(data.messages || [], mode);
      addToast(`${(data.messages || []).length} comentários gerados com IA!`, 'success');
      onClose();
    } catch (err) {
      addToast(err.message || 'Erro ao gerar roteiro com IA.', 'error');
    } finally {
      setGenerating(false);
      setGeneratingModalOpen(false);
    }
  };

  return (
    <div
      data-testid="ai-chat-script-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10050,
        padding: '20px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="ai-chat-script-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '580px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#ffffff',
          borderRadius: '16px',
          padding: '22px 24px',
          boxShadow: '0 25px 50px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={20} style={{ color: '#4f46e5' }} />
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a' }}>Gerar Roteiro do Chat com IA</h3>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Usa a transcrição salva ({videoTranscript?.length || 0} trechos)
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            aria-label="Fechar"
            style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', width: '30px', height: '30px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label className="input-label">Quantidade de mensagens (5 a 150)</label>
          <input
            type="number"
            min="5"
            max="150"
            value={messageCount}
            onChange={(e) => setMessageCount(e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="ai-script-count-input"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label className="input-label" style={{ margin: 0 }}>Público dos Comentários</label>
            <span data-testid="ai-gender-summary" style={{ fontSize: '12px', fontWeight: 600, color: '#4f46e5' }}>
              Mulheres: {femalePercentage}% · Homens: {100 - femalePercentage}%
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { label: 'Só Mulheres', value: 100, testId: 'btn-gender-only-female' },
              { label: 'Equilibrado (50/50)', value: 50, testId: 'btn-gender-balanced' },
              { label: 'Só Homens', value: 0, testId: 'btn-gender-only-male' },
            ].map((preset) => {
              const active = Number(femalePercentage) === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setFemalePercentage(preset.value)}
                  data-testid={preset.testId}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${active ? '#4f46e5' : '#cbd5e1'}`,
                    background: active ? '#eef2ff' : '#ffffff',
                    color: active ? '#4338ca' : '#475569',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value={femalePercentage}
            onChange={(e) => setFemalePercentage(Number(e.target.value))}
            aria-label="Porcentagem de comentários femininos"
            data-testid="ai-gender-slider"
            style={{ width: '100%', accentColor: '#4f46e5', cursor: 'pointer' }}
          />
        </div>

        <AiAudienceCountriesSection
          countries={audienceCountries}
          onChange={setAudienceCountries}
        />

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={includeReplies}
            onChange={(e) => setIncludeReplies(e.target.checked)}
            data-testid="checkbox-ai-include-replies"
            style={{ marginTop: '2px', cursor: 'pointer' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a' }}>
              Gerar respostas aos comentários (ADM + Usuários)
            </span>
            <span style={{ fontSize: '11.5px', color: '#64748b', lineHeight: 1.35 }}>
              ADM/Moderador responde dúvidas sobre o produto/oferta; usuários comuns respondem agradecimentos e interações sociais.
            </span>
          </div>
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label className="input-label">Nome de quem fala no vídeo (opcional)</label>
          <input
            type="text"
            placeholder="Ex: Aryaraj ou João (evita erros de transcrição no nome)"
            value={presenterName}
            onChange={(e) => setPresenterName(e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="ai-script-presenter-input"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label className="input-label">Administradores / Moderadores da call (opcional)</label>
          <input
            type="text"
            placeholder="Ex: Equipe de Suporte, Marcos (Admin), Bia"
            value={adminNames}
            onChange={(e) => setAdminNames(e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="ai-script-admins-input"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label className="input-label">Nomes de referência (opcional)</label>
          <input
            type="text"
            placeholder="Ex: Lucas, Camila, Roberto, Ana Paula"
            value={referenceNames}
            onChange={(e) => setReferenceNames(e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="ai-script-names-input"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label className="input-label">Instruções extras (opcional)</label>
          <textarea
            rows={3}
            placeholder="Ex: Focar em dúvidas sobre garantia e preço, mandar 111 no início e incluir 3 respostas do Suporte."
            value={extraInstructions}
            onChange={(e) => setExtraInstructions(e.target.value)}
            className="text-input"
            autoComplete="off"
            data-testid="ai-script-instructions-input"
          />
        </div>

        <div style={{ display: 'flex', gap: '14px', fontSize: '13px', color: '#334155' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
            <input type="radio" name="ai_script_mode" checked={mode === 'append'} onChange={() => setMode('append')} />
            <span>Adicionar ao roteiro atual</span>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
            <input type="radio" name="ai_script_mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
            <span>Substituir roteiro atual</span>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
          <button
            type="button"
            className="btn-modal-cancel"
            disabled={generating}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-modal-primary"
            disabled={generating}
            onClick={handleGenerate}
            data-testid="btn-confirm-generate-ai-script"
          >
            <Sparkles size={15} />
            <span>{generating ? 'Gerando roteiro...' : 'Gerar Comentários'}</span>
          </button>
        </div>
      </div>
      <VideoTranscribingModal
        isOpen={generating && generatingModalOpen}
        onMinimize={() => setGeneratingModalOpen(false)}
        title="Gerando Comentários com IA"
        description="Aguarde enquanto analisamos a transcrição do vídeo e criamos os comentários sincronizados na linha do tempo."
        statusLabel="Criando comentários do roteiro..."
        modalTestId="ai-generating-comments-modal"
        backdropTestId="ai-generating-comments-backdrop"
        minimizeButtonTestId="btn-minimize-generating-comments"
        zIndex={10075}
      />
    </div>
  );
}
