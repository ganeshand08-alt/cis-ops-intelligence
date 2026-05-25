import React, { useEffect, useState } from 'react'
import useStore from '../store/useStore.js'

const TYPE_STYLES = {
  success: { borderColor: 'var(--green)',  icon: '✓' },
  error:   { borderColor: 'var(--red)',    icon: '✕' },
  warning: { borderColor: 'var(--amber)',  icon: '⚠' },
  info:    { borderColor: 'var(--teal)',   icon: 'ℹ' }
}

function ToastItem({ toast }) {
  const removeToast = useStore((s) => s.removeToast)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // Trigger entrance
    requestAnimationFrame(() => setVisible(true))
    // Trigger exit slightly before removal
    const timer = setTimeout(() => setVisible(false), 3000)
    return () => clearTimeout(timer)
  }, [])

  const style = TYPE_STYLES[toast.type] || TYPE_STYLES.info

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.6rem',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderLeft: `4px solid ${style.borderColor}`,
        borderRadius: 'var(--radius)',
        padding: '0.75rem 1rem',
        boxShadow: 'var(--shadow)',
        minWidth: '260px',
        maxWidth: '380px',
        cursor: 'pointer',
        transition: 'opacity 0.3s ease, transform 0.3s ease',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateX(0)' : 'translateX(30px)'
      }}
      onClick={() => removeToast(toast.id)}
    >
      <span style={{ color: style.borderColor, fontWeight: 700, fontSize: '0.85rem', marginTop: '1px' }}>
        {style.icon}
      </span>
      <span style={{ color: 'var(--txt)', fontSize: '0.83rem', lineHeight: 1.45, flex: 1 }}>
        {toast.message}
      </span>
      <button
        onClick={(e) => { e.stopPropagation(); removeToast(toast.id) }}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--txt-faint)',
          cursor: 'pointer',
          fontSize: '0.9rem',
          padding: '0',
          lineHeight: 1
        }}
      >
        ×
      </button>
    </div>
  )
}

export function ToastContainer() {
  const toasts = useStore((s) => s.toasts)

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '1.5rem',
        right: '1.5rem',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        pointerEvents: 'none'
      }}
    >
      {toasts.map((toast) => (
        <div key={toast.id} style={{ pointerEvents: 'auto' }}>
          <ToastItem toast={toast} />
        </div>
      ))}
    </div>
  )
}

// Hook for consuming components
export function useToast() {
  const addToast = useStore((s) => s.addToast)
  return {
    showToast: (message, type = 'info') => addToast(message, type)
  }
}

export default ToastContainer
