import React from 'react';

function formatMmSs(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds || 0)));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function RetentionChartSvg({ curvePoints = [], pins = [], totalDuration = 2700, offerTriggerSeconds = null }) {
  if (!Array.isArray(curvePoints) || curvePoints.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
        Sem dados suficientes para desenhar a curva de retenção.
      </div>
    );
  }

  const width = 640;
  const height = 204;
  const padL = 38;
  const padR = 16;
  const padT = 28;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxDur = Math.max(60, Number(totalDuration || 2700));
  const hasOfferMarker = offerTriggerSeconds !== null && offerTriggerSeconds !== undefined && Number.isFinite(Number(offerTriggerSeconds)) && Number(offerTriggerSeconds) >= 0;
  const offerRatio = hasOfferMarker ? Math.min(1, Math.max(0, Number(offerTriggerSeconds) / maxDur)) : 0;
  const offerX = padL + offerRatio * innerW;
  const offerBadgeX = Math.min(width - padR - 46, Math.max(padL + 46, offerX));

  const coords = curvePoints.map((pt, idx) => {
    const xRatio = curvePoints.length > 1 ? idx / (curvePoints.length - 1) : 0;
    const x = padL + xRatio * innerW;
    const y = padT + innerH - (Math.min(100, Math.max(0, Number(pt.pct || 0))) / 100) * innerH;
    return { x, y, ...pt };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  return (
    <div data-testid="retention-chart-svg-wrapper" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="retentionAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((pct) => {
          const y = padT + innerH - (pct / 100) * innerH;
          return (
            <g key={pct}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth="1" />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {pct}%
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#retentionAreaGrad)" />
        <path d={linePath} fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {(pins || []).map((pin) => {
          const ratio = Math.min(1, Math.max(0, Number(pin.offset_seconds || 0) / maxDur));
          const x = padL + ratio * innerW;
          return (
            <g key={pin.id || `${pin.label}-${pin.offset_seconds}`}>
              <line x1={x} y1={padT} x2={x} y2={padT + innerH} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 3" />
              <circle cx={x} cy={padT + 4} r="3.5" fill="#f59e0b" />
            </g>
          );
        })}

        {hasOfferMarker && (
          <g data-testid="retention-chart-offer-marker">
            <line x1={offerX} y1={padT} x2={offerX} y2={padT + innerH} stroke="#10b981" strokeWidth="2" strokeDasharray="5 3" />
            <circle cx={offerX} cy={padT} r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
            <rect x={offerBadgeX - 44} y={4} width={88} height={18} rx={9} fill="#ecfdf5" stroke="#10b981" strokeWidth="1" />
            <text x={offerBadgeX} y={16} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#047857">
              Oferta ({formatMmSs(offerTriggerSeconds)})
            </text>
          </g>
        )}

        {coords.filter((_, i) => i % 3 === 0 || i === coords.length - 1).map((c) => (
          <text key={c.offset_seconds} x={c.x} y={height - 8} textAnchor="middle" fontSize="10" fill="#64748b">
            {c.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
