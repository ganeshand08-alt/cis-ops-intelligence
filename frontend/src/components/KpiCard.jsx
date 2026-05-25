import React from 'react'

export default function KpiCard({ label, value, subValue, accentColor, delta, deltaType, onClick, className }) {
  const accent = accentColor || 'var(--teal)'

  const deltaColor = deltaType === 'positive'
    ? 'var(--green)'
    : deltaType === 'negative'
    ? 'var(--red)'
    : 'var(--txt-muted)'

  const deltaPrefix = deltaType === 'positive' ? '▲' : deltaType === 'negative' ? '▼' : ''

  return (
    <div
      className={className}
      onClick={onClick}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderTop: `3px solid ${accent}`,
        borderRadius: 'var(--radius-lg)',
        padding: '1.1rem 1.4rem',
        boxShadow: 'var(--shadow)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
        transition: 'border-color 0.2s, box-shadow 0.2s, transform 0.15s',
        cursor: onClick ? 'pointer' : 'default'
      }}
    >
      <span
        style={{
          fontSize: '0.67rem',
          fontFamily: 'var(--font-body)',
          fontWeight: 600,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          color: accent,
          opacity: 0.9
        }}
      >
        {label}
      </span>

      <span
        style={{
          fontSize: '1.9rem',
          fontFamily: 'var(--font-display)',
          fontWeight: 800,
          color: 'var(--txt)',
          lineHeight: 1.1,
          letterSpacing: '-0.02em'
        }}
      >
        {value ?? '—'}
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        {subValue && (
          <span style={{ fontSize: '0.76rem', color: 'var(--txt-muted)' }}>
            {subValue}
          </span>
        )}
        {delta !== undefined && delta !== null && (
          <span style={{ fontSize: '0.74rem', color: deltaColor, fontWeight: 600 }}>
            {deltaPrefix} {delta}
          </span>
        )}
      </div>
    </div>
  )
}
