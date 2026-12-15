import React from 'react';
import { Clock, ShieldAlert, LogOut, Loader2 } from 'lucide-react';

export default function MeetWaitingRoomScreen({
  title = 'Reunião ao Vivo',
  status = 'waiting',
  userName = '',
  onLeave,
}) {
  const isRejected = status === 'rejected';

  return (
    <div
      data-testid="meet-waiting-room-screen"
      style={{
        minHeight: '100vh',
        width: '100%',
        background: 'radial-gradient(circle at top, #1e293b 0%, #0b1120 70%)',
        color: '#f8fafc',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'rgba(15, 23, 42, 0.92)',
          border: isRejected
            ? '1px solid rgba(248, 113, 113, 0.45)'
            : '1px solid rgba(99, 102, 241, 0.4)',
          borderRadius: '18px',
          padding: '32px 26px',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: isRejected ? 'rgba(239, 68, 68, 0.16)' : 'rgba(99, 102, 241, 0.18)',
            border: isRejected ? '1px solid rgba(248, 113, 113, 0.4)' : '1px solid rgba(129, 140, 248, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isRejected ? '#f87171' : '#818cf8',
          }}
        >
          {isRejected ? <ShieldAlert size={28} /> : <Clock size={28} />}
        </div>

        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: isRejected ? '#fca5a5' : '#a5b4fc',
          }}
        >
          {title}
        </span>

        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#ffffff' }}>
          {isRejected ? 'Entrada não autorizada' : 'Você está na Sala de Espera'}
        </h2>

        <p style={{ margin: 0, fontSize: '13.5px', color: '#cbd5e1', lineHeight: 1.55 }}>
          {isRejected
            ? 'Um administrador da reunião não autorizou sua entrada nesta sessão.'
            : `Olá${userName ? `, ${userName}` : ''}! Assim que um administrador liberar seu acesso, você entrará automaticamente na chamada.`}
        </p>

        {!isRejected && (
          <div
            data-testid="waiting-room-spinner"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 14px',
              borderRadius: '999px',
              background: 'rgba(99, 102, 241, 0.14)',
              border: '1px solid rgba(129, 140, 248, 0.35)',
              color: '#c7d2fe',
              fontSize: '12.5px',
              fontWeight: 600,
              marginTop: '4px',
            }}
          >
            <Loader2 size={14} className="spin" />
            <span>Aguardando liberação do anfitrião...</span>
          </div>
        )}

        {onLeave && (
          <button
            type="button"
            onClick={onLeave}
            data-testid="btn-leave-waiting-room"
            style={{
              marginTop: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              background: 'transparent',
              color: '#e2e8f0',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <LogOut size={15} />
            <span>{isRejected ? 'Voltar' : 'Sair da Espera'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
