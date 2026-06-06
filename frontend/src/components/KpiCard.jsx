import React from 'react'

export default function KpiCard({ label, value, subValue, accentColor, icon, iconBg, delta, deltaType, onClick, className }) {
  // deltaType: 'positive' | 'negative' | undefined
  // delta: numeric or string
  const isPositive = deltaType === 'positive'
  const isNegative = deltaType === 'negative'

  return (
    <div
      className={`glass rounded-2xl p-5 flex flex-col gap-3 transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:bg-[rgba(255,248,244,0.08)] hover:border-[rgba(255,248,244,0.14)]' : ''
      }${className ? ' ' + className : ''}`}
      style={{ boxShadow: 'var(--shadow-glass)' }}
      onClick={onClick}
    >
      <div className="flex items-center justify-between">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center text-lg glass-coral"
          style={iconBg ? { background: iconBg } : {}}
        >
          {icon || '📊'}
        </div>
        {(delta !== undefined && delta !== null) && (
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
            isPositive
              ? 'bg-[rgba(82,212,138,0.15)] text-[#52d48a]'
              : isNegative
              ? 'bg-[rgba(224,87,87,0.15)] text-[#e05757]'
              : 'bg-[rgba(255,248,244,0.08)] text-[rgba(245,237,232,0.62)]'
          }`}>
            {isPositive ? '↑ ' : isNegative ? '↓ ' : ''}{delta}
          </span>
        )}
      </div>
      <div>
        <div
          className="text-2xl font-bold text-[var(--txt)]"
          style={{ letterSpacing: '-0.02em' }}
        >
          {value ?? '—'}
        </div>
        <div className="text-xs text-[var(--txt-muted)] mt-0.5 font-medium tracking-wide uppercase">
          {label}
        </div>
        {subValue && (
          <div className="text-xs text-[var(--txt-faint)] mt-1">{subValue}</div>
        )}
      </div>
    </div>
  )
}
