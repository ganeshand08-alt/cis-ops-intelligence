import React from 'react'
import { useLocation } from 'react-router-dom'
import useStore from '../store/useStore.js'

const ROUTE_TITLES = {
  '/':           'Practice Overview',
  '/activities': 'Activity Explorer',
  '/team':       'Team & Capacity',
  '/automation': 'Automation Catalogue',
  '/tickets':    'Ticket Intelligence',
  '/estimator':  'Contract Estimator',
  '/settings':   'Settings'
}

export default function Topbar({ onAddAccount, onSaveChanges, saving }) {
  const location = useLocation()
  const editMode     = useStore((s) => s.editMode)
  const toggleEdit   = useStore((s) => s.toggleEditMode)
  const toggleSidebar= useStore((s) => s.toggleSidebar)

  const title = ROUTE_TITLES[location.pathname] || 'CIS Ops Intelligence'

  return (
    <header
      style={{
        height: 'var(--header-h)',
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0 1.5rem',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        flexShrink: 0
      }}
    >
      {/* Sidebar toggle */}
      <button
        className="btn btn-ghost"
        onClick={toggleSidebar}
        style={{ padding: '0.4rem 0.6rem', fontSize: '1rem' }}
        title="Toggle sidebar"
      >
        ☰
      </button>

      {/* Page title */}
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1rem',
          fontWeight: 700,
          color: 'var(--txt)',
          flex: 1
        }}
      >
        {title}
      </h1>

      {/* Edit mode indicator */}
      {editMode && (
        <span
          style={{
            fontSize: '0.72rem',
            background: 'var(--amber-dim)',
            color: 'var(--amber)',
            border: '1px solid rgba(212,144,15,0.32)',
            borderRadius: '20px',
            padding: '0.2rem 0.65rem',
            fontWeight: 600,
            letterSpacing: '0.04em'
          }}
        >
          EDIT MODE
        </span>
      )}

      {/* Actions */}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        {editMode && onAddAccount && (
          <button className="btn btn-ghost" onClick={onAddAccount}>
            + Add Account
          </button>
        )}

        {editMode && onSaveChanges && (
          <button
            className="btn btn-teal"
            onClick={onSaveChanges}
            disabled={saving}
          >
            {saving ? '⏳ Saving…' : '💾 Save Changes'}
          </button>
        )}

        <button
          className={`btn ${editMode ? 'btn-amber' : 'btn-ghost'}`}
          onClick={toggleEdit}
          title={editMode ? 'Exit edit mode' : 'Enter edit mode'}
        >
          {editMode ? '✕ Exit Edit' : '✏️ Edit Mode'}
        </button>

        <button
          className="btn btn-ghost"
          onClick={() => window.print()}
          title="Export to PDF"
        >
          🖨️ Export
        </button>
      </div>
    </header>
  )
}
