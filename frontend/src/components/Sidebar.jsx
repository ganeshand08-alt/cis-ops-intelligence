import React, { useRef } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'
import { importExcel, confirmImport } from '../api/client.js'
import { useToast } from './Toast.jsx'

const NAV_ITEMS = [
  { icon: '🏠', label: 'Practice Overview',   path: '/'           },
  { icon: '⚡', label: 'Activity Explorer',   path: '/activities' },
  { icon: '👥', label: 'Team & Capacity',     path: '/team'         },
  { icon: '☁️', label: 'Cloud Estate',        path: '/cloud-estate' },
  { icon: '🤖', label: 'Automation',          path: '/automation' },
  { icon: '🎫', label: 'Ticket Intelligence', path: '/tickets'    },
  { icon: '📋', label: 'Contract Estimator',  path: '/estimator'  },
  { icon: '⚙️', label: 'Settings',            path: '/settings'   }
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
      // Step 1: stage (parse + preview)
      const stageRes = await importExcel(formData)
      const { import_id } = stageRes.data
      if (!import_id) throw new Error('No import ID returned from server')
      // Step 2: commit — writes staged data to DB
      await confirmImport(import_id)
      const now = new Date().toLocaleTimeString()
      setLastImport(now)
      showToast('Excel imported — data is now live. Reload any view to see updates.', 'success')
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error')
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
        background: 'var(--navy)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'width 0.25s ease, min-width 0.25s ease',
        flexShrink: 0,
        height: '100vh',
        position: 'sticky',
        top: 0
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: '1rem 1.25rem',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          height: 'var(--header-h)',
          flexShrink: 0
        }}
      >
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: '8px',
            background: 'var(--teal)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.8rem',
            fontWeight: 800,
            color: '#fff',
            flexShrink: 0
          }}
        >
          CI
        </div>
        <div style={{ overflow: 'hidden' }}>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: '0.82rem',
              color: '#fff',
              whiteSpace: 'nowrap'
            }}
          >
            CIS Ops Intel
          </div>
          <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)', whiteSpace: 'nowrap' }}>
            UST Cloud Services
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '0.75rem 0', overflowY: 'auto' }}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            style={({ isActive }) => ({
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              padding: '0.55rem 1.25rem',
              fontSize: '0.82rem',
              fontWeight: 500,
              color: isActive ? 'var(--teal)' : 'rgba(255,255,255,0.6)',
              background: isActive ? 'rgba(19,168,158,0.12)' : 'transparent',
              borderLeft: isActive ? '3px solid var(--teal)' : '3px solid transparent',
              textDecoration: 'none',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
              cursor: 'pointer'
            })}
            onMouseEnter={(e) => {
              const el = e.currentTarget
              if (!el.classList.contains('active')) {
                el.style.color = 'rgba(255,255,255,0.9)'
                el.style.background = 'rgba(255,255,255,0.05)'
              }
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget
              if (!el.classList.contains('active')) {
                el.style.color = 'rgba(255,255,255,0.6)'
                el.style.background = 'transparent'
              }
            }}
          >
            <span style={{ fontSize: '0.9rem', flexShrink: 0 }}>{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Import Section */}
      <div
        style={{
          padding: '1rem 1.25rem',
          borderTop: '1px solid rgba(255,255,255,0.07)',
          flexShrink: 0
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
        <button
          className="btn btn-teal"
          style={{ width: '100%', justifyContent: 'center', fontSize: '0.78rem' }}
          onClick={() => fileRef.current?.click()}
          disabled={importing}
        >
          {importing ? '⏳ Importing…' : '📥 Import Excel'}
        </button>
        {lastImport && (
          <p
            style={{
              marginTop: '0.5rem',
              fontSize: '0.68rem',
              color: 'rgba(255,255,255,0.35)',
              textAlign: 'center'
            }}
          >
            Last import: {lastImport}
          </p>
        )}
      </div>
    </aside>
  )
}
