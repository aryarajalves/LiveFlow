import React from 'react';
import { Layout, CheckCircle, Users } from 'lucide-react';

export const DEFAULT_LANDING_CONFIG = {
  badgeText: 'SESSÃO EXCLUSIVA 100% ONLINE & GRATUITA',
  subtitle: 'Descubra o passo a passo prático para transformar gravações em transmissões com sensação 100% ao vivo, chat dinâmico e pico de conversão com ofertas automáticas.',
  benefit1: 'Roteiro de chat programado que parece 100% orgânico',
  benefit2: 'Ofertas e gatilhos de escassez no momento exato do pitch',
  benefit3: 'Zero armazenamento no servidor local com hospedagem em nuvem',
  socialProofCount: '+4.200 infoprodutores e afiliados',
  socialProofText: 'já multiplicaram suas conversões com este formato',
  cardTitle: 'Garanta Sua Vaga Gratuita',
  cardSubtitle: 'Preencha seus dados abaixo para liberar o acesso imediato à sala.',
  buttonText: 'ENTRAR NA TRANSMISSÃO AGORA',
};

export default function WebinarLandingEditor({ config = {}, onChange }) {
  const current = { ...DEFAULT_LANDING_CONFIG, ...config };

  const handleChange = (field, val) => {
    onChange({ ...current, [field]: val });
  };

  return (
    <div className="landing-copy-editor" data-testid="landing-copy-editor">
      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Texto da Faixa / Selo Superior</label>
          <input
            type="text"
            className="text-input"
            value={current.badgeText}
            onChange={(e) => handleChange('badgeText', e.target.value)}
            placeholder="Ex: SESSÃO EXCLUSIVA 100% ONLINE & GRATUITA"
            data-testid="input-landing-badge"
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Descrição / Promessa Principal (Subtítulo)</label>
          <textarea
            className="text-input textarea-input"
            rows="3"
            value={current.subtitle}
            onChange={(e) => handleChange('subtitle', e.target.value)}
            placeholder="Descreva a grande promessa ou benefício da sua transmissão..."
            data-testid="input-landing-subtitle"
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Benefício 1 (Bullet Point)</label>
          <input
            type="text"
            className="text-input"
            value={current.benefit1}
            onChange={(e) => handleChange('benefit1', e.target.value)}
            data-testid="input-landing-benefit1"
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Benefício 2 (Bullet Point)</label>
          <input
            type="text"
            className="text-input"
            value={current.benefit2}
            onChange={(e) => handleChange('benefit2', e.target.value)}
            data-testid="input-landing-benefit2"
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Benefício 3 (Bullet Point)</label>
          <input
            type="text"
            className="text-input"
            value={current.benefit3}
            onChange={(e) => handleChange('benefit3', e.target.value)}
            data-testid="input-landing-benefit3"
          />
        </div>
      </div>

      <div className="form-row two-cols">
        <div className="form-group">
          <label className="input-label">Número da Prova Social</label>
          <input
            type="text"
            className="text-input"
            value={current.socialProofCount}
            onChange={(e) => handleChange('socialProofCount', e.target.value)}
            placeholder="Ex: +4.200 infoprodutores"
            data-testid="input-landing-socialcount"
          />
        </div>
        <div className="form-group">
          <label className="input-label">Texto da Prova Social</label>
          <input
            type="text"
            className="text-input"
            value={current.socialProofText}
            onChange={(e) => handleChange('socialProofText', e.target.value)}
            placeholder="Ex: já multiplicaram suas conversões..."
            data-testid="input-landing-socialtext"
          />
        </div>
      </div>

      <div className="form-row two-cols">
        <div className="form-group">
          <label className="input-label">Título do Card de Inscrição</label>
          <input
            type="text"
            className="text-input"
            value={current.cardTitle}
            onChange={(e) => handleChange('cardTitle', e.target.value)}
            data-testid="input-landing-cardtitle"
          />
        </div>
        <div className="form-group">
          <label className="input-label">Texto do Botão CTA</label>
          <input
            type="text"
            className="text-input"
            value={current.buttonText}
            onChange={(e) => handleChange('buttonText', e.target.value)}
            data-testid="input-landing-btntext"
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group full-width">
          <label className="input-label">Subtítulo do Card de Inscrição</label>
          <input
            type="text"
            className="text-input"
            value={current.cardSubtitle}
            onChange={(e) => handleChange('cardSubtitle', e.target.value)}
            data-testid="input-landing-cardsubtitle"
          />
        </div>
      </div>
    </div>
  );
}
