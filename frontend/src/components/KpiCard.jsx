import React from 'react'

export default function KpiCard({ label, value, subValue, accentColor, icon, iconBg, delta, deltaType, onClick, className }) {
  const accent = accentColor || 'var(--teal)'

  const deltaClass = deltaType === 'positive' ? 'up' : deltaType === 'negative' ? 'down' : 'neu'
  const deltaPrefix = deltaType === 'positive' ? '↑' : deltaType === 'negative' ? '↓' : ''

  return (
    <div
      className={`kpi-card${onClick ? ' kpi-clickable' : ''}${className ? ' ' + className : ''}`}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      {icon && (
        <div className="kpi-icon" style={{ background: iconBg || 'var(--teal-dim)' }}>
          <span style={{ fontSize: '1.2rem' }}>{icon}</span>
        </div>
      )}

      <div className="kpi-value" style={{ color: 'var(--txt)' }}>
        {value ?? '—'}
      </div>

      <div className="kpi-label">{label}</div>

      {(subValue || delta !== undefined) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {subValue && (
            <span style={{ fontSize: '0.74rem', color: 'var(--txt-faint)' }}>{subValue}</span>
          )}
          {delta !== undefined && delta !== null && (
            <span className={`kpi-delta ${deltaClass}`}>
              {deltaPrefix} {delta}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
