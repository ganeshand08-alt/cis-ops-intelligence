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
      background: 'rgba(14,12,11,0.80)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderBottom: '1px solid rgba(255,248,244,0.07)',
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      padding: '0 1.5rem',
      position: 'sticky',
      top: 0,
      zIndex: 100,
      flexShrink: 0,
      boxShadow: '0 1px 24px rgba(0,0,0,0.25)',
    }}>

      {/* Sidebar toggle */}
      <button
        onClick={toggleSidebar}
        style={{
          width: 34, height: 34,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(255,248,244,0.05)',
          border: '1px solid rgba(255,248,244,0.08)',
          borderRadius: '8px', cursor: 'pointer', color: 'var(--txt-muted)',
          fontSize: '1rem', flexShrink: 0,
          transition: 'background 0.15s, border-color 0.15s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(255,248,244,0.10)'
          e.currentTarget.style.borderColor = 'rgba(255,248,244,0.15)'
          e.currentTarget.style.color = 'var(--txt)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(255,248,244,0.05)'
          e.currentTarget.style.borderColor = 'rgba(255,248,244,0.08)'
          e.currentTarget.style.color = 'var(--txt-muted)'
        }}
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
            background: 'rgba(255,248,244,0.05)',
            border: '1px solid rgba(255,248,244,0.08)',
            borderRadius: '8px', padding: '0.3rem 0.7rem', cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,248,244,0.10)'
            e.currentTarget.style.color = 'var(--txt)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255,248,244,0.05)'
            e.currentTarget.style.color = 'var(--txt-muted)'
          }}
          title="Back to Practice Overview"
        >
          ← Back
        </button>
      )}

      {/* Page title + subtitle */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="gradient-text" style={{
          fontWeight: 700, fontSize: '0.95rem', letterSpacing: '-0.01em', lineHeight: 1.2,
        }}>
          {title}
        </div>
        {sub && (
          <div style={{
            fontSize: '0.7rem', color: 'var(--txt-muted)', marginTop: '0.05rem',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: 0.6,
          }}>
            {sub}
          </div>
        )}
      </div>

      {/* Search bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.5rem',
        background: 'rgba(255,248,244,0.05)',
        border: '1px solid rgba(255,248,244,0.08)',
        borderRadius: '10px',
        padding: '0.35rem 0.75rem',
        flexShrink: 0, width: 200,
        transition: 'border-color 0.15s, background 0.15s',
      }}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = 'rgba(224,112,85,0.35)'
          e.currentTarget.style.background = 'rgba(255,248,244,0.08)'
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = 'rgba(255,248,244,0.08)'
          e.currentTarget.style.background = 'rgba(255,248,244,0.05)'
        }}
      >
        <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', flexShrink: 0, opacity: 0.5 }}>🔍</span>
        <input
          type="text"
          placeholder="Search here..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            background: 'transparent',
            border: 'none',
            outline: 'none',
            fontSize: '0.78rem',
            color: 'var(--txt)',
            width: '100%',
          }}
        />
      </div>

      {/* Right actions */}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>

        {/* Edit mode badge */}
        {editMode && (
          <span style={{
            fontSize: '0.68rem',
            background: 'rgba(200,137,60,0.18)',
            color: 'var(--amber-brand)',
            border: '1px solid rgba(200,137,60,0.30)',
            borderRadius: '20px',
            padding: '0.2rem 0.65rem', fontWeight: 600, letterSpacing: '0.05em',
          }}>EDIT MODE</span>
        )}

        {editMode && onAddAccount && (
          <button
            onClick={onAddAccount}
            style={{
              fontSize: '0.76rem', fontWeight: 500,
              background: 'rgba(255,248,244,0.06)',
              border: '1px solid rgba(255,248,244,0.12)',
              color: 'var(--txt-muted)',
              borderRadius: '8px', padding: '0.3rem 0.65rem', cursor: 'pointer',
            }}
          >+ Account</button>
        )}
        {editMode && onSaveChanges && (
          <button
            onClick={onSaveChanges}
            disabled={saving}
            style={{
              fontSize: '0.76rem', fontWeight: 600,
              background: saving ? 'rgba(224,112,85,0.4)' : 'linear-gradient(135deg, var(--coral) 0%, var(--amber-brand) 100%)',
              color: '#fff',
              border: 'none',
              borderRadius: '8px', padding: '0.3rem 0.75rem', cursor: saving ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 10px rgba(224,112,85,0.25)',
            }}
          >
            {saving ? '⏳ Saving…' : '💾 Save'}
          </button>
        )}

        {/* Edit toggle */}
        <button
          onClick={toggleEdit}
          title={editMode ? 'Exit edit mode' : 'Enter edit mode'}
          style={{
            fontSize: '0.76rem', fontWeight: 600,
            background: editMode
              ? 'linear-gradient(135deg, var(--coral) 0%, var(--amber-brand) 100%)'
              : 'rgba(255,248,244,0.06)',
            color: editMode ? '#fff' : 'var(--txt-muted)',
            border: editMode ? 'none' : '1px solid rgba(255,248,244,0.10)',
            borderRadius: '8px', padding: '0.3rem 0.75rem', cursor: 'pointer',
            boxShadow: editMode ? '0 2px 10px rgba(224,112,85,0.25)' : 'none',
            transition: 'all 0.15s',
          }}
        >
          {editMode ? '✕ Exit' : '✏️ Edit'}
        </button>

        {/* Export */}
        <button
          onClick={() => window.print()}
          title="Export to PDF"
          style={{
            width: 34, height: 34,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(255,248,244,0.05)',
            border: '1px solid rgba(255,248,244,0.08)',
            borderRadius: '8px', cursor: 'pointer',
            fontSize: '0.88rem',
            transition: 'background 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,248,244,0.10)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,248,244,0.05)' }}
        >
          🖨️
        </button>

        {/* Date chip */}
        <div style={{
          fontSize: '0.72rem', fontWeight: 500, color: 'var(--txt-muted)',
          background: 'rgba(255,248,244,0.05)',
          border: '1px solid rgba(255,248,244,0.08)',
          borderRadius: '8px', padding: '0.3rem 0.65rem', whiteSpace: 'nowrap',
        }}>
          {dateStr}
        </div>

        {/* Avatar */}
        <div
          title="Admin"
          style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--coral), var(--amber))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.7rem', fontWeight: 700, color: '#fff', flexShrink: 0,
            cursor: 'pointer',
            boxShadow: '0 2px 10px rgba(224,112,85,0.35)',
          }}
        >
          G
        </div>
      </div>
    </header>
  )
}
