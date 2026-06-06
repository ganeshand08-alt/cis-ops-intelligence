import React, { useState, useEffect, useCallback } from 'react'
import { getAccounts, getAccountSummary, updateAccount, getResources, getCloudEstate, getActivities, getAutomations, getTickets } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

// ─── Helpers ───────────────────────────────────────────────────────────────

function fmtUSD(n) {
  if (n == null) return '—'
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function StatusBadge({ status }) {
  const map = {
    Active:   { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
    Inactive: { bg: 'var(--surface3)',       fg: 'var(--txt-muted)' },
    Prospect: { bg: 'rgba(249,115,22,.12)', fg: '#ea580c' },
  }
  const c = map[status] || map.Inactive
  return (
    <span style={{
      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
      background: c.bg, color: c.fg,
    }}>{status}</span>
  )
}

function CloudPill({ cloud }) {
  if (!cloud) return null
  const styles = {
    AWS:   { bg: 'rgba(249,115,22,.12)', fg: '#f97316' },
    Azure: { bg: 'rgba(124,58,237,.12)', fg: '#7c3aed' },
    Both:  { bg: 'rgba(109,40,217,.1)',  fg: '#6d28d9' },
  }
  const s = styles[cloud] || styles.AWS
  return (
    <span style={{
      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 600,
      background: s.bg, color: s.fg,
    }}>{'☁'} {cloud}</span>
  )
}

function SupportBadge({ model }) {
  if (!model) return null
  return (
    <span style={{
      padding: '0.1rem 0.45rem', borderRadius: 20, fontSize: '0.64rem', fontWeight: 700,
      background: model === '24x7' ? 'rgba(239,68,68,.12)' : 'rgba(59,130,246,.12)',
      color: model === '24x7' ? '#dc2626' : '#2563eb',
    }}>{model}</span>
  )
}

function KpiMini({ label, value, accent }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: '0.2rem',
      background: 'var(--surface)', borderRadius: 'var(--radius)',
      border: '1px solid var(--border)', padding: '0.75rem 1rem',
    }}>
      <span style={{ fontSize: '0.65rem', fontWeight: 600, color: accent || 'var(--teal)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--txt)', fontFamily: 'var(--font-display)' }}>{value ?? '—'}</span>

      {/* Ticket Breakdown */}
      {tickets.some(t => (t.volume_per_month || 0) > 0) && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Ticket Breakdown</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {totalTickets.toLocaleString()} / mo
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', marginBottom: '0.35rem', paddingBottom: '0.35rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)' }}>Type</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Vol / mo</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Effort hrs</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {tickets.filter(t => (t.volume_per_month || 0) > 0).map((t, i) => (
                <div key={t.ticket_type_id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>{t.name}</span>
                    {t.category && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', marginLeft: '0.4rem' }}>{t.category}</span>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.88rem', textAlign: 'right', minWidth: 60 }}>
                    {(t.volume_per_month || 0).toLocaleString()}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', textAlign: 'right', minWidth: 60 }}>
                    {(t.effort_hrs || 0).toFixed(1)} h
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Automations */}
      {automations.length > 0 && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Automations</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {automations.length}
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
                  'In Build': { bg: 'rgba(251,191,36,.12)', fg: '#d97706' },
                  Planned:    { bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' },
                  Retired:    { bg: 'var(--surface3)',      fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} className='detail-row'>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                        {[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' \xb7 ')}
                      </div>
                    </div>
                    <span style={{
                      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
                      background: sc.bg, color: sc.fg, flexShrink: 0,
                    }}>{a.status}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

// ─── AccountListPanel ──────────────────────────────────────────────────────

function AccountListPanel({ accounts, selectedId, onSelect, loading }) {
  return (
    <div style={{
      width: 280, minWidth: 280, maxWidth: 280,
      borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      background: 'var(--surface)', height: '100%', overflow: 'hidden',
    }}>
      <div style={{
        padding: '1rem 1.15rem 0.75rem',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0,
      }}>
        <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--txt)' }}>Accounts</span>
        <span style={{
          fontSize: '0.68rem', fontWeight: 700,
          background: 'var(--surface3)', color: 'var(--txt-muted)',
          padding: '0.1rem 0.5rem', borderRadius: 20,
        }}>{accounts.length}</span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '0.5rem 0.6rem' }}>
        {loading ? (
          <div style={{ padding: '1rem', color: 'var(--txt-muted)', fontSize: '0.8rem' }}>Loading...</div>
        ) : accounts.length === 0 ? (
          <div style={{ padding: '1rem', color: 'var(--txt-muted)', fontSize: '0.8rem' }}>No accounts found.</div>
        ) : accounts.map(acc => {
          const isSelected = acc.id === selectedId
          return (
            <div
              key={acc.id}
              onClick={() => onSelect(acc.id)}
              style={{
                padding: '0.7rem 0.85rem',
                borderRadius: 'var(--radius)',
                marginBottom: '0.25rem',
                cursor: 'pointer',
                background: isSelected ? 'var(--surface2)' : 'transparent',
                borderLeft: isSelected ? '3px solid var(--teal)' : '3px solid transparent',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--surface3)' }}
              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
            >
              <div style={{ fontWeight: 600, fontSize: '0.83rem', color: 'var(--txt)', marginBottom: '0.35rem' }}>{acc.name}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
                <StatusBadge status={acc.status} />
                <CloudPill cloud={acc.cloud_primary} />
                {acc.support_model && <SupportBadge model={acc.support_model} />}
                {acc.monthly_revenue != null && (
                  <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>
                    {fmtUSD(acc.monthly_revenue)}/mo
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Ticket Breakdown */}
      {tickets.some(t => (t.volume_per_month || 0) > 0) && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Ticket Breakdown</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {totalTickets.toLocaleString()} / mo
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', marginBottom: '0.35rem', paddingBottom: '0.35rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)' }}>Type</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Vol / mo</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Effort hrs</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {tickets.filter(t => (t.volume_per_month || 0) > 0).map((t, i) => (
                <div key={t.ticket_type_id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>{t.name}</span>
                    {t.category && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', marginLeft: '0.4rem' }}>{t.category}</span>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.88rem', textAlign: 'right', minWidth: 60 }}>
                    {(t.volume_per_month || 0).toLocaleString()}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', textAlign: 'right', minWidth: 60 }}>
                    {(t.effort_hrs || 0).toFixed(1)} h
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Automations */}
      {automations.length > 0 && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Automations</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {automations.length}
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
                  'In Build': { bg: 'rgba(251,191,36,.12)', fg: '#d97706' },
                  Planned:    { bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' },
                  Retired:    { bg: 'var(--surface3)',      fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} className='detail-row'>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                        {[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' \xb7 ')}
                      </div>
                    </div>
                    <span style={{
                      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
                      background: sc.bg, color: sc.fg, flexShrink: 0,
                    }}>{a.status}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

// ─── SupportModelCard ──────────────────────────────────────────────────────

function SupportModelCard({ account, editMode, editState, onChange }) {
  return (
    <div style={{
      background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 'var(--radius)', padding: '1rem 1.25rem', marginBottom: '1.25rem',
    }}>
      <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--txt-faint)', marginBottom: '0.85rem' }}>
        Support Model
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '1rem' }}>

        {/* Coverage */}
        <div>
          <div style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.3rem' }}>Coverage</div>
          {editMode ? (
            <select
              value={editState.support_model || ''}
              onChange={e => onChange('support_model', e.target.value || null)}
              style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}
            >
              <option value=''>Not set</option>
              <option value='24x7'>24x7</option>
              <option value='8x5'>8x5</option>
            </select>
          ) : account.support_model ? (
            <SupportBadge model={account.support_model} />
          ) : (
            <span style={{ color: 'var(--txt-faint)' }}>—</span>
          )}
        </div>

        {/* NOC */}
        <div>
          <div style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.3rem' }}>NOC</div>
          {editMode ? (
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', cursor: 'pointer' }}>
              <input
                type='checkbox'
                checked={editState.noc_in_scope === true}
                onChange={e => onChange('noc_in_scope', e.target.checked)}
              />
              In-scope
            </label>
          ) : account.noc_in_scope == null ? (
            <span style={{ color: 'var(--txt-faint)' }}>—</span>
          ) : (
            <span style={{
              padding: '0.15rem 0.55rem', borderRadius: 20, fontSize: '0.73rem', fontWeight: 600,
              background: account.noc_in_scope ? 'rgba(20,184,166,.12)' : 'var(--surface3)',
              color: account.noc_in_scope ? 'var(--teal)' : 'var(--txt-muted)',
            }}>{account.noc_in_scope ? 'In-scope' : 'External team'}</span>
          )}
        </div>

        {/* Project Activities */}
        <div>
          <div style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.3rem' }}>Project Activities</div>
          {editMode ? (
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', cursor: 'pointer' }}>
              <input
                type='checkbox'
                checked={editState.has_project_activities === true}
                onChange={e => onChange('has_project_activities', e.target.checked)}
              />
              Yes
            </label>
          ) : account.has_project_activities == null ? (
            <span style={{ color: 'var(--txt-faint)' }}>—</span>
          ) : (
            <span style={{
              padding: '0.15rem 0.55rem', borderRadius: 20, fontSize: '0.73rem', fontWeight: 600,
              background: account.has_project_activities ? 'rgba(16,185,129,.12)' : 'var(--surface3)',
              color: account.has_project_activities ? '#059669' : 'var(--txt-muted)',
            }}>{account.has_project_activities ? 'Yes' : 'No'}</span>
          )}
        </div>

        {/* Team Model */}
        <div>
          <div style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.3rem' }}>Team Model</div>
          {editMode ? (
            <select
              value={editState.team_model || ''}
              onChange={e => onChange('team_model', e.target.value || null)}
              style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}
            >
              <option value=''>Not set</option>
              <option value='Shared'>Shared</option>
              <option value='Dedicated'>Dedicated</option>
            </select>
          ) : (
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)' }}>{account.team_model || '—'}</span>
          )}
        </div>

        {/* Monthly Revenue */}
        <div>
          <div style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.3rem' }}>Monthly Revenue</div>
          {editMode ? (
            <input
              type='number' min='0' step='100'
              value={editState.monthly_revenue ?? ''}
              onChange={e => onChange('monthly_revenue', e.target.value === '' ? null : parseFloat(e.target.value))}
              placeholder='0'
              style={{ width: 120, fontSize: '0.8rem', padding: '0.25rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}
            />
          ) : (
            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--txt)' }}>{fmtUSD(account.monthly_revenue)}</span>
          )}
        </div>

        {/* End User Entities */}
        <div>
          <div style={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.3rem' }}>End User Entities</div>
          {editMode ? (
            <input
              type='number' min='0' step='1'
              value={editState.end_user_entities ?? ''}
              onChange={e => onChange('end_user_entities', e.target.value === '' ? null : parseInt(e.target.value, 10))}
              placeholder='0'
              style={{ width: 80, fontSize: '0.8rem', padding: '0.25rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}
            />
          ) : (
            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--txt)' }}>{account.end_user_entities ?? '—'}</span>
          )}
        </div>

      </div>

      {/* Ticket Breakdown */}
      {tickets.some(t => (t.volume_per_month || 0) > 0) && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Ticket Breakdown</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {totalTickets.toLocaleString()} / mo
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', marginBottom: '0.35rem', paddingBottom: '0.35rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)' }}>Type</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Vol / mo</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Effort hrs</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {tickets.filter(t => (t.volume_per_month || 0) > 0).map((t, i) => (
                <div key={t.ticket_type_id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>{t.name}</span>
                    {t.category && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', marginLeft: '0.4rem' }}>{t.category}</span>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.88rem', textAlign: 'right', minWidth: 60 }}>
                    {(t.volume_per_month || 0).toLocaleString()}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', textAlign: 'right', minWidth: 60 }}>
                    {(t.effort_hrs || 0).toFixed(1)} h
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Automations */}
      {automations.length > 0 && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Automations</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {automations.length}
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
                  'In Build': { bg: 'rgba(251,191,36,.12)', fg: '#d97706' },
                  Planned:    { bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' },
                  Retired:    { bg: 'var(--surface3)',      fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} className='detail-row'>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                        {[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' \xb7 ')}
                      </div>
                    </div>
                    <span style={{
                      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
                      background: sc.bg, color: sc.fg, flexShrink: 0,
                    }}>{a.status}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

// ─── AccountDetailPanel ────────────────────────────────────────────────────

function AccountDetailPanel({ accountId, accountBase }) {
  const { showToast } = useToast()
  const [summary,     setSummary]     = useState(null)
  const [resources,   setResources]   = useState([])
  const [estate,      setEstate]      = useState([])
  const [activities,  setActivities]  = useState([])
  const [automations, setAutomations] = useState([])
  const [tickets,     setTickets]     = useState([])
  const [loading,     setLoading]     = useState(false)
  const [editMode,    setEditMode]    = useState(false)
  const [saving,      setSaving]      = useState(false)
  const [editState,   setEditState]   = useState({})

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const [sumRes, resRes, estateRes, actRes, autoRes, ticketRes] = await Promise.allSettled([
        getAccountSummary(accountId),
        getResources({ account_id: accountId }),
        getCloudEstate(accountId),
        getActivities({ account_id: accountId, in_scope: true }),
        getAutomations({ account_id: accountId }),
        getTickets(accountId),
      ])
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data)
      if (resRes.status === 'fulfilled') setResources(resRes.value.data || [])
      if (estateRes.status === 'fulfilled') setEstate(estateRes.value.data || [])
      if (actRes.status === 'fulfilled') setActivities((actRes.value.data || []).filter(a => a.in_scope))
      if (autoRes.status === 'fulfilled') setAutomations(autoRes.value.data || [])
      if (ticketRes.status === 'fulfilled') setTickets(ticketRes.value.data || [])
    } catch (err) {
      showToast('Failed to load account detail: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [accountId])

  useEffect(() => {
    setSummary(null)
    setResources([])
    setEstate([])
    setActivities([])
    setAutomations([])
    setTickets([])
    setEditMode(false)
    load()
  }, [load])

  const account = summary || accountBase

  function startEdit() {
    setEditState({
      support_model:          account.support_model          ?? null,
      noc_in_scope:           account.noc_in_scope           ?? null,
      has_project_activities: account.has_project_activities ?? null,
      team_model:             account.team_model             ?? null,
      monthly_revenue:        account.monthly_revenue        ?? null,
      end_user_entities:      account.end_user_entities      ?? null,
      aws_account_count:      account.aws_account_count      ?? null,
      azure_account_count:    account.azure_account_count    ?? null,
    })
    setEditMode(true)
  }

  function cancelEdit() { setEditMode(false); setEditState({}) }

  async function saveEdit() {
    setSaving(true)
    try {
      await updateAccount(accountId, editState)
      showToast('Account updated.', 'success')
      setEditMode(false)
      await load()
    } catch (err) {
      showToast('Save failed: ' + err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  function onChange(field, value) {
    setEditState(prev => ({ ...prev, [field]: value }))
  }

  if (loading && !account) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <LoadingSpinner message='Loading account...' />
    </div>
  )

  if (!account) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--txt-muted)', fontSize: '0.9rem' }}>
      Select an account from the list
    </div>
  )

  const billableResources = resources.filter(r => !r.is_customer_side)
  const billableFTE       = billableResources.reduce((s, r) => s + (r.allocation_fte || 0), 0)
  const totalTickets      = tickets.reduce((s, t) => s + (t.volume_per_month || 0), 0)
  const estateRows        = (Array.isArray(estate) ? estate : []).filter(e => (e.quantity || 0) > 0).sort((a, b) => b.quantity - a.quantity)
  const actByCategory     = activities.reduce((acc, a) => {
    const cat = a.category_name || 'Other'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(a)
    return acc
  }, {})

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>

      {/* Hero */}
      <div className='account-hero' style={{ marginBottom: '1.25rem' }}>
        <div className='account-avatar'>
          {account.name?.[0]?.toUpperCase() || '?'}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h2 className='account-name'>{account.name}</h2>
            <span style={{
              padding: '0.2rem 0.7rem', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600,
              background: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)',
            }}>{account.status}</span>
            {editMode ? (
              <div style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto' }}>
                <button className='btn btn-teal' onClick={saveEdit} disabled={saving} style={{ fontSize: '0.78rem', padding: '0.3rem 0.9rem' }}>
                  {saving ? 'Saving...' : 'Save'}
                </button>
                <button className='btn btn-ghost' onClick={cancelEdit} style={{ fontSize: '0.78rem', padding: '0.3rem 0.9rem' }}>
                  Cancel
                </button>
              </div>
            ) : (
              <button
                className='btn btn-ghost'
                onClick={startEdit}
                style={{ marginLeft: 'auto', fontSize: '0.76rem', padding: '0.3rem 0.9rem', background: 'rgba(255,255,255,0.15)', color: '#fff', border: '1px solid rgba(255,255,255,0.3)' }}
              >
                Edit
              </button>
            )}
          </div>
          <div className='account-meta'>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
              fontSize: '0.72rem', fontWeight: 600, padding: '0.2rem 0.65rem', borderRadius: 20,
              background: 'rgba(255,255,255,0.15)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)',
            }}>{'☁'} {account.cloud_primary || 'Unknown'}</span>
            {account.contract_type && (
              <span className='info-pill'>{account.contract_type}</span>
            )}
          </div>
        </div>
      </div>

      {/* Support Model Card */}
      <SupportModelCard account={account} editMode={editMode} editState={editState} onChange={onChange} />

      {/* Cloud account count inputs in edit mode */}
      {editMode && (
        <div style={{
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', padding: '1rem 1.25rem', marginBottom: '1.25rem',
          display: 'flex', gap: '2rem', alignItems: 'flex-start', flexWrap: 'wrap',
        }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--txt-faint)', width: '100%' }}>
            Cloud Account Counts
          </div>
          <div>
            <div style={{ fontSize: '0.65rem', fontWeight: 600, color: '#f97316', marginBottom: '0.3rem' }}>AWS Accounts</div>
            <input
              type='number' min='0' step='1'
              value={editState.aws_account_count ?? ''}
              onChange={e => onChange('aws_account_count', e.target.value === '' ? null : parseInt(e.target.value, 10))}
              placeholder='0'
              style={{ width: 80, fontSize: '0.8rem', padding: '0.25rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}
            />
          </div>
          <div>
            <div style={{ fontSize: '0.65rem', fontWeight: 600, color: '#7c3aed', marginBottom: '0.3rem' }}>Azure Accounts</div>
            <input
              type='number' min='0' step='1'
              value={editState.azure_account_count ?? ''}
              onChange={e => onChange('azure_account_count', e.target.value === '' ? null : parseInt(e.target.value, 10))}
              placeholder='0'
              style={{ width: 80, fontSize: '0.8rem', padding: '0.25rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}
            />
          </div>
        </div>
      )}

      {/* KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <KpiMini label='Billable FTE'        value={billableFTE.toFixed(1)}  accent='var(--teal)' />
        <KpiMini label='Activities in Scope' value={activities.length}       accent='var(--amber)' />
        <KpiMini label='Automations Live'    value={automations.filter(a => a.status === 'Live').length} accent='var(--green)' />
        <KpiMini label='Cloud Resources'     value={estateRows.reduce((s, e) => s + e.quantity, 0).toLocaleString()} accent='var(--purple)' />
        <KpiMini label='Monthly Tickets'     value={totalTickets > 0 ? totalTickets.toLocaleString() : '—'} accent='var(--sky)' />
      </div>

      {/* Cloud Estate */}
      <div className='detail-section' style={{ marginBottom: '1rem' }}>
        <div className='detail-section-header'>
          <span>Cloud Estate</span>
          {estateRows.length > 0 && (
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {estateRows.length} types
            </span>
          )}
        </div>
        <div className='detail-section-body'>
          {account.aws_account_count != null && (account.cloud_primary === 'AWS' || account.cloud_primary === 'Both') && (
            <div className='detail-row' style={{ marginBottom: '0.35rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f97316' }}>{'☁'} AWS Accounts managed</span>
              <span style={{ fontWeight: 700, color: '#f97316', fontSize: '0.9rem' }}>{account.aws_account_count}</span>
            </div>
          )}
          {account.azure_account_count != null && (account.cloud_primary === 'Azure' || account.cloud_primary === 'Both') && (
            <div className='detail-row' style={{ marginBottom: '0.35rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#7c3aed' }}>{'☁'} Azure Accounts managed</span>
              <span style={{ fontWeight: 700, color: '#7c3aed', fontSize: '0.9rem' }}>{account.azure_account_count}</span>
            </div>
          )}
          {estateRows.length === 0 ? (
            <p className='detail-empty'>No cloud estate data for this account.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {estateRows.map((e, i) => (
                <div key={i} className='detail-row'>
                  <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>
                    {e.resource_type_name || e.resource_type || e.type || 'Resource ' + (i + 1)}
                  </span>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.9rem' }}>
                    {(e.quantity || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Team Roster */}
      <div className='detail-section' style={{ marginBottom: '1rem' }}>
        <div className='detail-section-header'>
          <span>Team Roster</span>
          <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
            {billableResources.length}
          </span>
        </div>
        <div className='detail-section-body'>
          {billableResources.length === 0 ? (
            <p className='detail-empty'>No resources assigned to this account.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {billableResources.map((r, i) => (
                <div key={r.id || i} className='detail-row'>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{r.name}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                      {[r.band, r.primary_skill, r.track].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--txt-muted)' }}>
                    {(r.allocation_fte || 0).toFixed(1)} FTE
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Activity Scope */}
      {activities.length > 0 && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Activity Scope</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {activities.length}
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '0.5rem' }}>
              {Object.entries(actByCategory).sort().map(([cat, acts]) => (
                <div key={cat} style={{ background: 'var(--surface3)', borderRadius: 'var(--radius)', padding: '0.65rem 0.85rem' }}>
                  <div style={{ fontSize: '0.69rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--teal)', marginBottom: '0.4rem' }}>
                    {cat} ({acts.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    {acts.map((a, i) => (
                      <span key={i} style={{ fontSize: '0.77rem', color: 'var(--txt-muted)' }}>
                        {a.name || a.activity_name || a.description || 'Activity ' + (i + 1)}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}


      {/* Ticket Breakdown */}
      {tickets.some(t => (t.volume_per_month || 0) > 0) && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Ticket Breakdown</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {totalTickets.toLocaleString()} / mo
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', marginBottom: '0.35rem', paddingBottom: '0.35rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)' }}>Type</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Vol / mo</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Effort hrs</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {tickets.filter(t => (t.volume_per_month || 0) > 0).map((t, i) => (
                <div key={t.ticket_type_id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>{t.name}</span>
                    {t.category && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', marginLeft: '0.4rem' }}>{t.category}</span>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.88rem', textAlign: 'right', minWidth: 60 }}>
                    {(t.volume_per_month || 0).toLocaleString()}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', textAlign: 'right', minWidth: 60 }}>
                    {(t.effort_hrs || 0).toFixed(1)} h
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Automations */}
      {automations.length > 0 && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Automations</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {automations.length}
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
                  'In Build': { bg: 'rgba(251,191,36,.12)', fg: '#d97706' },
                  Planned:    { bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' },
                  Retired:    { bg: 'var(--surface3)',      fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} className='detail-row'>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                        {[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' \xb7 ')}
                      </div>
                    </div>
                    <span style={{
                      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
                      background: sc.bg, color: sc.fg, flexShrink: 0,
                    }}>{a.status}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

// ─── Main View ─────────────────────────────────────────────────────────────

export default function AccountHubView() {
  const { showToast } = useToast()
  const [accounts,    setAccounts]    = useState([])
  const [selectedId,  setSelectedId]  = useState(null)
  const [listLoading, setListLoading] = useState(true)

  useEffect(() => {
    setListLoading(true)
    getAccounts()
      .then(res => setAccounts(res.data || []))
      .catch(err => showToast('Failed to load accounts: ' + err.message, 'error'))
      .finally(() => setListLoading(false))
  }, [])

  const selectedAccount = accounts.find(a => a.id === selectedId) || null

  return (
    <div style={{
      display: 'flex',
      height: 'calc(100vh - var(--header-h, 56px))',
      overflow: 'hidden',
      background: 'var(--bg)',
    }}>
      <AccountListPanel
        accounts={accounts}
        selectedId={selectedId}
        onSelect={setSelectedId}
        loading={listLoading}
      />
      {selectedId == null ? (
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--txt-muted)', fontSize: '0.95rem',
          flexDirection: 'column', gap: '0.5rem',
        }}>
          <div style={{ fontSize: '2rem' }}>&#127970;</div>
          <div>Select an account to view details</div>
        </div>
      ) : (
        <AccountDetailPanel
          key={selectedId}
          accountId={selectedId}
          accountBase={selectedAccount}
        />
      )}

      {/* Ticket Breakdown */}
      {tickets.some(t => (t.volume_per_month || 0) > 0) && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Ticket Breakdown</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {totalTickets.toLocaleString()} / mo
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', marginBottom: '0.35rem', paddingBottom: '0.35rem', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)' }}>Type</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Vol / mo</span>
              <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 60 }}>Effort hrs</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {tickets.filter(t => (t.volume_per_month || 0) > 0).map((t, i) => (
                <div key={t.ticket_type_id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.5rem', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>{t.name}</span>
                    {t.category && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', marginLeft: '0.4rem' }}>{t.category}</span>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.88rem', textAlign: 'right', minWidth: 60 }}>
                    {(t.volume_per_month || 0).toLocaleString()}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', textAlign: 'right', minWidth: 60 }}>
                    {(t.effort_hrs || 0).toFixed(1)} h
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Automations */}
      {automations.length > 0 && (
        <div className='detail-section' style={{ marginBottom: '1rem' }}>
          <div className='detail-section-header'>
            <span>Automations</span>
            <span style={{ fontSize: '0.7rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.15rem 0.55rem', borderRadius: 20, fontWeight: 600 }}>
              {automations.length}
            </span>
          </div>
          <div className='detail-section-body'>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
                  'In Build': { bg: 'rgba(251,191,36,.12)', fg: '#d97706' },
                  Planned:    { bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' },
                  Retired:    { bg: 'var(--surface3)',      fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} className='detail-row'>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                        {[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' \xb7 ')}
                      </div>
                    </div>
                    <span style={{
                      padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.67rem', fontWeight: 700,
                      background: sc.bg, color: sc.fg, flexShrink: 0,
                    }}>{a.status}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
