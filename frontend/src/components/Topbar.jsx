import React, { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import useStore from '../store/useStore.js'

const ROUTE_TITLES = {
  '/':             'Practice Overview',
  '/activities':   'Activity Explorer',
  '/team':         'Team & Capacity',
  '/cloud-estate': 'Cloud Estate',
  '/automation':   'Automation Catalogue',
  '/tickets':      'Ticket Intelligence',
  '/estimator':    'Contract Estimator',
  '/settings':     'Settings',
}

const ROUTE_SUBTITLES = {
  '/':             'UST Cloud Infrastructure Services — all accounts at a glance',
  '/activities':   'Scope coverage across 80 activities and 4 accounts',
  '/team':         'Resource roster, bands and FTE allocation',
  '/cloud-estate': 'Cloud assets and resource counts by account',
  '/automation':   'Live and in-build automations across the practice',
  '/tickets':      'Ticket volume, effort and trends',
  '/estimator':    'FTE and skill mix estimation for new accounts',
  '/settings':     'Import data, configure coefficients and export',
}

function useDynamicTitle(pathname, accounts) {
  if (pathname === '/') return { title: ROUTE_TITLES['/'], sub: ROUTE_SUBTITLES['/'] }
  const accountMatch = pathname.match(/^\/accounts\/(\d+)$/)
  if (accountMatch) {
    const id = parseInt(accountMatch[1], 10)
    const acc = (accounts || []).find((a) => a.id === id)
    return { title: acc ? acc.name : 'Account Detail', sub: 'Full account summary' }
  }
  return { title: ROUTE_TITLES[pathname] || 'CIS Ops Intelligence', sub: ROUTE_SUBTITLES[pathname] || '' }
}

export default function Topbar({ onAddAccount, onSaveChanges, saving }) {
  const location      = useLocation()
  const navigate      = useNavigate()
  const editMode      = useStore((s) => s.editMode)
  const toggleEdit    = useStore((s) => s.toggleEditMode)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const accounts      = useStore((s) => s.accounts)
  const [search, setSearch] = useState('')

  const { title, sub }   = useDynamicTitle(location.pathname, accounts)
  const isAccountDetail  = /^\/accounts\/\d+$/.test(location.pathname)
  const now              = new Date()
  const dateStr          = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <header style={{
      height: 'var(--header-h)',
      background: '#ffffff',
      borderBottom: '1px solid var(--border)',
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      padding: '0 1.5rem',
      position: 'sticky',
      top: 0,
      zIndex: 100,
      flexShrink: 0,
      boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
    }}>

      {/* Sidebar toggle */}
      <button
        onClick={toggleSidebar}
        style={{
          width: 34, height: 34,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'transparent', border: '1px solid var(--border)',
          borderRadius: '8px', cursor: 'pointer', color: 'var(--txt-muted)',
          fontSize: '1rem', flexShrink: 0,
          transition: 'background 0.15s, border-color 0.15s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface3)'; e.currentTarget.style.borderColor = 'var(--border-med)' }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'var(--border)' }}
        title="Toggle sidebar"
      >
        ☰
      </button>

      {/* Back button on account detail */}
      {isAccountDetail && (
        <button
          onClick={() => navigate('/')}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.3rem',
            fontSize: '0.78rem', fontWeight: 500, color: 'var(--txt-muted)',
            background: 'transparent', border: '1px solid var(--border)',
            borderRadius: '8px', padding: '0.3rem 0.7rem', cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface3)'; e.currentTarget.style.color = 'var(--txt)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--txt-muted)' }}
          title="Back to Practice Overview"
        >
          ← Back
        </button>
      )}

      {/* Page title + subtitle */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--txt)', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
          {title}
        </div>
        {sub && (
          <div style={{ fontSize: '0.7rem', color: 'var(--txt-faint)', marginTop: '0.05rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {sub}
          </div>
        )}
      </div>

      {/* Search bar */}
      <div className="search-bar" style={{ flexShrink: 0 }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--txt-faint)', flexShrink: 0 }}>🔍</span>
        <input
          type="text"
          placeholder="Search here..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: '100%' }}
        />
      </div>

      {/* Right actions */}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>

        {/* Edit mode badge */}
        {editMode && (
          <span style={{
            fontSize: '0.7rem', background: 'var(--amber-dim)', color: 'var(--amber)',
            border: '1px solid rgba(245,158,11,.3)', borderRadius: '20px',
            padding: '0.2rem 0.65rem', fontWeight: 600, letterSpacing: '0.04em',
          }}>EDIT MODE</span>
        )}

        {editMode && onAddAccount && (
          <button className="btn btn-ghost btn-sm" onClick={onAddAccount}>+ Account</button>
        )}
        {editMode && onSaveChanges && (
          <button className="btn btn-teal btn-sm" onClick={onSaveChanges} disabled={saving}>
            {saving ? '⏳ Saving…' : '💾 Save'}
          </button>
        )}

        {/* Edit toggle */}
        <button
          className={`btn btn-sm ${editMode ? 'btn-amber' : 'btn-ghost'}`}
          onClick={toggleEdit}
          title={editMode ? 'Exit edit mode' : 'Enter edit mode'}
        >
          {editMode ? '✕ Exit' : '✏️ Edit'}
        </button>

        {/* Export */}
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => window.print()}
          title="Export to PDF"
          style={{ padding: '0.28rem 0.7rem' }}
        >
          🖨️
        </button>

        {/* Date chip */}
        <div style={{
          fontSize: '0.72rem', fontWeight: 500, color: 'var(--txt-muted)',
          background: 'var(--surface2)', border: '1px solid var(--border)',
          borderRadius: '8px', padding: '0.3rem 0.65rem', whiteSpace: 'nowrap',
        }}>
          {dateStr}
        </div>

        {/* Avatar */}
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          background: 'linear-gradient(135deg, #14b8a6, #8b5cf6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '0.7rem', fontWeight: 700, color: '#fff', flexShrink: 0,
          cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
        }} title="Admin">
          G
        </div>
      </div>
    </header>
  )
}
