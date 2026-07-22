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
        background: '#1E2128',
        borderRight: '1px solid #2C313B',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 0.25s ease, min-width 0.25s ease',
        flexShrink: 0,
        height: '100vh',
        position: 'sticky',
        top: 0,
        boxShadow: '4px 0 24px -12px rgba(20,19,16,0.35)',
      }}
    >
      {/* Logo / Branding */}
      <div style={{
        padding: '0 1.25rem',
        height: 'var(--header-h)',
        display: 'flex', alignItems: 'center', gap: '0.75rem',
        borderBottom: '1px solid #2C313B', flexShrink: 0,
      }}>
        <div style={{
          width: 34, height: 34, borderRadius: '10px',
          background: 'linear-gradient(135deg, #2E9C5B 0%, #0E7C86 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '0.78rem', fontWeight: 800, color: '#fff', flexShrink: 0,
          boxShadow: '0 4px 14px rgba(74,222,128,0.30)',
          letterSpacing: '-0.5px',
        }}>CI</div>
        <div style={{ overflow: 'hidden' }}>
          <div style={{
            fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', letterSpacing: '-0.01em',
            color: '#D7DBE2',
          }}>
            CIS Ops Intel
          </div>
          <div style={{ fontSize: '0.62rem', color: '#9AA1AC', whiteSpace: 'nowrap', fontWeight: 400 }}>
            UST Cloud Services
          </div>
        </div>
      </div>

      {/* Nav section label */}
      <div style={{ padding: '1.25rem 1.25rem 0.4rem', flexShrink: 0 }}>
        <span style={{
          fontSize: '0.62rem', fontWeight: 600, color: '#7C838F',
          textTransform: 'uppercase', letterSpacing: '0.1em',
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
              background: isActive ? 'rgba(74,222,128,0.12)' : 'transparent',
              color: isActive ? '#4ADE80' : '#9AA1AC',
              borderLeft: isActive ? '2px solid #4ADE80' : '2px solid transparent',
              fontSize: '0.82rem',
              fontWeight: isActive ? 600 : 500,
              transition: 'all 0.15s',
            })}
            onMouseEnter={(e) => {
              const el = e.currentTarget
              const border = el.style.borderLeft
              const isActive = border && border.includes('#4ADE80')
              if (!isActive) {
                el.style.background = '#23272F'
                el.style.color = '#D7DBE2'
              }
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget
              const border = el.style.borderLeft
              const isActive = border && border.includes('#4ADE80')
              if (!isActive) {
                el.style.background = 'transparent'
                el.style.color = '#9AA1AC'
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
        background: '#23272F',
        border: '1px solid #2C313B',
        borderRadius: '12px', padding: '1rem', flexShrink: 0,
      }}>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleFileChange} />
        <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#4ADE80', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
          Quick Import
        </div>
        <button
          style={{
            width: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
            fontSize: '0.76rem', fontWeight: 600,
            padding: '0.45rem 0',
            background: 'linear-gradient(135deg, #2E9C5B 0%, #0E7C86 100%)',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            opacity: 1,
            boxShadow: '0 2px 10px rgba(74,222,128,0.24)',
            transition: 'opacity 0.15s',
          }}
          onClick={() => fileRef.current?.click()}
          disabled={importing}
        >
          {importing ? '⏳ Importing…' : '📥 Upload Excel'}
        </button>
        {lastImport && (
          <p style={{ marginTop: '0.4rem', fontSize: '0.62rem', color: '#9AA1AC', textAlign: 'center' }}>
            Last: {lastImport}
          </p>
        )}
      </div>
    </aside>
  )
}
