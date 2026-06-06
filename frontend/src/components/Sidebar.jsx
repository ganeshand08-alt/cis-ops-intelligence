import React, { useRef } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { importExcel, confirmImport } from '../api/client.js'
import { useToast } from './Toast.jsx'

const NAV_ITEMS = [
  { icon: '⊞', label: 'Practice Overview',   path: '/'            },
  { icon: '🏢', label: 'Account Hub',         path: '/accounts-hub'},
  { icon: '⚡', label: 'Activity Explorer',   path: '/activities'  },
  { icon: '👥', label: 'Team & Capacity',     path: '/team'        },
  { icon: '☁️', label: 'Cloud Estate',        path: '/cloud-estate'},
  { icon: '🤖', label: 'Automation',          path: '/automation'  },
  { icon: '🎫', label: 'Ticket Intelligence', path: '/tickets'     },
  { icon: '📋', label: 'Contract Estimator',  path: '/estimator'   },
  { icon: '⚙️', label: 'Settings',            path: '/settings'    },
]

export default function Sidebar() {
  const sidebarOpen = useStore((s) => s.sidebarOpen)
  const { showToast } = useToast()
  const fileRef = useRef(null)
  const [importing, setImporting] = React.useState(false)
  const [lastImport, setLastImport] = React.useState(null)

  const handleFileChange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setImporting(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const stageRes = await importExcel(formData)
      const { import_id } = stageRes.data
      if (!import_id) throw new Error('No import ID returned from server')
      await confirmImport(import_id)
      const now = new Date().toLocaleTimeString()
      setLastImport(now)
      showToast('Excel imported — data is now live. Reload any view to see updates.', 'success')
    } catch (err) {
      showToast('Import failed: ' + err.message, 'error')
    } finally {
      setImporting(false)
      e.target.value = ''
    }
  }

  return (
    <aside
      style={{
        width: sidebarOpen ? 'var(--sidebar-w)' : '0',
        minWidth: sidebarOpen ? 'var(--sidebar-w)' : '0',
        background: 'rgba(14,12,11,0.85)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        borderRight: '1px solid rgba(255,248,244,0.07)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 0.25s ease, min-width 0.25s ease',
        flexShrink: 0,
        height: '100vh',
        position: 'sticky',
        top: 0,
        boxShadow: '4px 0 32px rgba(0,0,0,0.35), inset -1px 0 0 rgba(224,112,85,0.06)',
      }}
    >
      {/* Logo / Branding */}
      <div style={{
        padding: '0 1.25rem',
        height: 'var(--header-h)',
        display: 'flex', alignItems: 'center', gap: '0.75rem',
        borderBottom: '1px solid rgba(255,248,244,0.07)', flexShrink: 0,
      }}>
        <div style={{
          width: 34, height: 34, borderRadius: '10px',
          background: 'linear-gradient(135deg, var(--coral) 0%, var(--amber) 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '0.78rem', fontWeight: 800, color: '#fff', flexShrink: 0,
          boxShadow: '0 4px 14px rgba(224,112,85,0.40)',
          letterSpacing: '-0.5px',
        }}>CI</div>
        <div style={{ overflow: 'hidden' }}>
          <div className="gradient-text" style={{
            fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', letterSpacing: '-0.01em',
          }}>
            CIS Ops Intel
          </div>
          <div style={{ fontSize: '0.62rem', color: 'var(--txt-muted)', whiteSpace: 'nowrap', fontWeight: 400, opacity: 0.7 }}>
            UST Cloud Services
          </div>
        </div>
      </div>

      {/* Nav section label */}
      <div style={{ padding: '1.25rem 1.25rem 0.4rem', flexShrink: 0 }}>
        <span style={{
          fontSize: '0.62rem', fontWeight: 600, color: 'var(--txt-muted)',
          textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.5,
        }}>
          Navigation
        </span>
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, padding: '0.25rem 0.75rem', overflowY: 'auto' }}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              'flex items-center gap-3 mb-0.5 rounded-xl transition-all duration-150 text-sm font-medium'
            }
            style={({ isActive }) => ({
              textDecoration: 'none',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.55rem 0.75rem 0.55rem 0.65rem',
              borderRadius: '12px',
              marginBottom: '0.15rem',
              background: isActive ? 'var(--coral-dim)' : 'transparent',
              color: isActive ? 'var(--coral-light)' : 'var(--txt-muted)',
              borderLeft: isActive ? '2px solid var(--coral)' : '2px solid transparent',
              fontSize: '0.82rem',
              fontWeight: isActive ? 600 : 500,
              transition: 'all 0.15s',
            })}
            onMouseEnter={(e) => {
              const el = e.currentTarget
              const bg = el.style.background
              const isActive = bg && (bg.includes('coral-dim') || bg === 'var(--coral-dim)')
              if (!isActive) {
                el.style.background = 'rgba(255,248,244,0.06)'
                el.style.color = 'var(--txt)'
              }
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget
              const border = el.style.borderLeft
              const isActive = border && border.includes('var(--coral)')
              if (!isActive) {
                el.style.background = 'transparent'
                el.style.color = 'var(--txt-muted)'
              }
            }}
          >
            <span style={{ fontSize: '0.95rem', flexShrink: 0, width: 20, textAlign: 'center' }}>{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Quick import card */}
      <div style={{
        margin: '0 0.75rem 1rem',
        background: 'rgba(224,112,85,0.09)',
        border: '1px solid rgba(224,112,85,0.20)',
        borderRadius: '12px', padding: '1rem', flexShrink: 0,
        backdropFilter: 'blur(8px)',
      }}>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleFileChange} />
        <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--coral-light)', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
          Quick Import
        </div>
        <button
          style={{
            width: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
            fontSize: '0.76rem', fontWeight: 600,
            padding: '0.45rem 0',
            background: 'linear-gradient(135deg, var(--coral) 0%, var(--amber) 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            opacity: 1,
            boxShadow: '0 2px 10px rgba(224,112,85,0.30)',
            transition: 'opacity 0.15s',
          }}
          onClick={() => fileRef.current?.click()}
          disabled={importing}
        >
          {importing ? '⏳ Importing…' : '📥 Upload Excel'}
        </button>
        {lastImport && (
          <p style={{ marginTop: '0.4rem', fontSize: '0.62rem', color: 'var(--txt-muted)', textAlign: 'center', opacity: 0.65 }}>
            Last: {lastImport}
          </p>
        )}
      </div>
    </aside>
  )
}
