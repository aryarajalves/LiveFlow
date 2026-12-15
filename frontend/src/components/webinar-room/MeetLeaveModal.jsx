import React, { useState, useEffect } from 'react';
import { LogOut, Power, Crown } from 'lucide-react';
import './meet-participants-modal.css';

export default function MeetLeaveModal({
  isOpen,
  remotePeersCount = 0,
  remotePeers = [],
  onCancel,
  onLeaveAlone,
  onTransferAndLeave,
  onEndForAll,
}) {
  const adminPeers = remotePeers.filter((p) => p.isAdmin && !p.isSuperAdmin);
  const candidatePeers = adminPeers.length > 0 ? adminPeers : remotePeers;
  const [selectedPeerId, setSelectedPeerId] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    setSelectedPeerId(candidatePeers[0]?.id || '');
    const handleEsc = (e) => {
      if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onCancel, remotePeers.length]);

  if (!isOpen) return null;

  const selectedPeer = candidatePeers.find((p) => p.id === selectedPeerId) || candidatePeers[0] || null;
  const hasCandidates = candidatePeers.length > 0 && typeof onTransferAndLeave === 'function';

  return (
    <div
      className="meet-modal-backdrop"
      data-testid="meet-leave-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meet-leave-modal-title"
    >
      <div
        className="meet-modal-card"
        data-testid="meet-leave-modal"
        style={{
          maxWidth: '460px',
          width: '100%',
          background: 'linear-gradient(180deg, #1b1f2a 0%, #141720 100%)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: '16px',
          padding: '26px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.78)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '18px' }}>
          <h3
            id="meet-leave-modal-title"
            style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#f8fafc' }}
          >
            Como você deseja sair da reunião?
          </h3>
          <p style={{ margin: 0, fontSize: '13.5px', color: '#94a3b8', lineHeight: 1.5 }}>
            {remotePeersCount > 0
              ? `Você é o Super Admin e há mais ${remotePeersCount} participante(s) na sala. Escolha se deseja passar o Super Admin para alguém ou encerrar a chamada e expulsar todos.`
              : 'Você é o Super Admin da sala. Escolha se deseja apenas sair ou encerrar a chamada para todos.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {hasCandidates ? (
            <div
              style={{
                padding: '12px',
                borderRadius: '12px',
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <label style={{ fontSize: '12px', fontWeight: 700, color: '#fcd34d' }}>
                {adminPeers.length > 0 ? 'Passar Super Admin para um Admin:' : 'Passar Super Admin para um participante:'}
              </label>
              <select
                value={selectedPeer?.id || ''}
                onChange={(e) => setSelectedPeerId(e.target.value)}
                data-testid="select-next-superadmin"
                style={{
                  width: '100%',
                  padding: '9px 10px',
                  borderRadius: '8px',
                  border: '1px solid rgba(148, 163, 184, 0.3)',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontSize: '13px',
                }}
              >
                {candidatePeers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || 'Participante'} {p.isAdmin ? '(Admin)' : '(Participante)'}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid="btn-transfer-and-leave"
                onClick={() => selectedPeer && onTransferAndLeave(selectedPeer.id, selectedPeer.name || 'Participante')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #facc15 0%, #f59e0b 100%)',
                  color: '#0f172a',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <Crown size={16} />
                <span>Passar Super Admin e Sair</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="btn-leave-alone"
              onClick={onLeaveAlone}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                width: '100%',
                padding: '12px 16px',
                borderRadius: '10px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                background: 'rgba(51, 65, 85, 0.75)',
                color: '#f8fafc',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogOut size={16} />
              <span>Sair sozinho (manter sala ativa)</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-end-for-all"
            onClick={onEndForAll}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              width: '100%',
              padding: '12px 16px',
              borderRadius: '10px',
              border: '1px solid rgba(239, 68, 68, 0.45)',
              background: 'linear-gradient(135deg, #ef4444, #dc2626)',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 6px 18px rgba(239, 68, 68, 0.28)',
            }}
          >
            <Power size={16} />
            <span>Encerrar chamada e expulsar todos</span>
          </button>

          <button
            type="button"
            data-testid="btn-cancel-leave-modal"
            onClick={onCancel}
            style={{
              width: '100%',
              padding: '10px 16px',
              marginTop: '4px',
              borderRadius: '10px',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              background: 'transparent',
              color: '#94a3b8',
              fontSize: '13.5px',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
