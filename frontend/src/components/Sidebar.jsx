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
        background: '#ffffff',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 0.25s ease, min-width 0.25s ease',
        flexShrink: 0,
        height: '100vh',
        position: 'sticky',
        top: 0,
        boxShadow: '2px 0 12px rgba(0,0,0,0.04)',
      }}
    >
      {/* Logo */}
      <div style={{
        padding: '0 1.25rem',
        height: 'var(--header-h)',
        display: 'flex', alignItems: 'center', gap: '0.7rem',
        borderBottom: '1px solid var(--border)', flexShrink: 0,
      }}>
        <div style={{
          width: 34, height: 34, borderRadius: '10px',
          background: 'linear-gradient(135deg, #14b8a6 0%, #0e9488 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '0.78rem', fontWeight: 800, color: '#fff', flexShrink: 0,
          boxShadow: '0 4px 10px rgba(20,184,166,.35)', letterSpacing: '-0.5px',
        }}>CI</div>
        <div style={{ overflow: 'hidden' }}>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--txt)', whiteSpace: 'nowrap', letterSpacing: '-0.01em' }}>
            CIS Ops Intel
          </div>
          <div style={{ fontSize: '0.62rem', color: 'var(--txt-faint)', whiteSpace: 'nowrap', fontWeight: 400 }}>
            UST Cloud Services
          </div>
        </div>
      </div>

      {/* Nav label */}
      <div style={{ padding: '1.25rem 1.25rem 0.4rem', flexShrink: 0 }}>
        <span style={{ fontSize: '0.64rem', fontWeight: 600, color: 'var(--txt-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Main Menu
        </span>
      </div>

      {/* Nav items */}
      <nav style={{ flex: 1, padding: '0.25rem 0.75rem', overflowY: 'auto' }}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            style={({ isActive }) => ({
              display: 'flex', alignItems: 'center', gap: '0.65rem',
              padding: '0.6rem 0.85rem', marginBottom: '0.15rem',
              fontSize: '0.82rem',
              fontWeight: isActive ? 600 : 500,
              color: isActive ? '#fff' : 'var(--txt-muted)',
              background: isActive ? 'linear-gradient(135deg, #14b8a6 0%, #0e9488 100%)' : 'transparent',
              borderRadius: '10px', textDecoration: 'none', transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              boxShadow: isActive ? '0 4px 12px rgba(20,184,166,.25)' : 'none',
            })}
            onMouseEnter={(e) => {
              const active = e.currentTarget.style.background.includes('gradient')
              if (!active) { e.currentTarget.style.background = 'var(--surface3)'; e.currentTarget.style.color = 'var(--txt)' }
            }}
            onMouseLeave={(e) => {
              const active = e.currentTarget.style.background.includes('gradient')
              if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--txt-muted)' }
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
        background: 'linear-gradient(135deg, #f0fdfb 0%, #e6faf8 100%)',
        border: '1px solid rgba(20,184,166,.2)',
        borderRadius: '12px', padding: '1rem', flexShrink: 0,
      }}>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleFileChange} />
        <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--teal)', marginBottom: '0.5rem' }}>
          Quick Import
        </div>
        <button
          className="btn btn-teal"
          style={{ width: '100%', justifyContent: 'center', fontSize: '0.76rem', padding: '0.4rem 0' }}
          onClick={() => fileRef.current?.click()}
          disabled={importing}
        >
          {importing ? 'Importing…' : '📥 Upload Excel'}
        </button>
        {lastImport && (
          <p style={{ marginTop: '0.4rem', fontSize: '0.64rem', color: 'var(--txt-faint)', textAlign: 'center' }}>
            Last: {lastImport}
          </p>
        )}
      </div>
    </aside>
  )
}
