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
    <div style={{ flex: 1, overflowY: 'auto', padding: '0.85rem 1rem', background: 'var(--bg)' }}>

      {/* Compact hero */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem',
        background: 'linear-gradient(135deg, #2e1065 0%, #4c1d95 50%, #6d28d9 100%)',
        borderRadius: 'var(--radius)', padding: '0.75rem 1rem',
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 9, flexShrink: 0,
          background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', fontSize: '1rem', fontWeight: 800, color: '#fff',
        }}>
          {account.name?.[0]?.toUpperCase() || '?'}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#fff' }}>{account.name}</span>
            <span style={{ padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.66rem', fontWeight: 600, background: 'rgba(255,255,255,0.2)', color: '#fff' }}>{account.status}</span>
            <span style={{ padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.66rem', fontWeight: 600, background: 'rgba(255,255,255,0.15)', color: '#fff' }}>{'\u2601'} {account.cloud_primary || 'Unknown'}</span>
            {account.contract_type && <span style={{ padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.66rem', background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.85)' }}>{account.contract_type}</span>}
            {editMode ? (
              <div style={{ display: 'flex', gap: '0.35rem', marginLeft: 'auto' }}>
                <button className='btn btn-teal' onClick={saveEdit} disabled={saving} style={{ fontSize: '0.72rem', padding: '0.22rem 0.7rem' }}>{saving ? 'Saving…' : 'Save'}</button>
                <button className='btn btn-ghost' onClick={cancelEdit} style={{ fontSize: '0.72rem', padding: '0.22rem 0.7rem', background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)' }}>Cancel</button>
              </div>
            ) : (
              <button className='btn btn-ghost' onClick={startEdit} style={{ marginLeft: 'auto', fontSize: '0.7rem', padding: '0.22rem 0.7rem', background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.25)' }}>Edit</button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.55rem', marginTop: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {account.support_model && <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '0.08rem 0.42rem', borderRadius: 20, background: account.support_model === '24x7' ? 'rgba(239,68,68,.3)' : 'rgba(59,130,246,.3)', color: '#fff' }}>{account.support_model}</span>}
            {account.team_model && <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.72)', fontWeight: 500 }}>{account.team_model} team</span>}
            {account.noc_in_scope != null && <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.65)' }}>NOC {account.noc_in_scope ? 'in-scope' : 'external'}</span>}
            {account.monthly_revenue != null && <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.78)', fontWeight: 600 }}>{fmtUSD(account.monthly_revenue)}/mo</span>}
            {account.end_user_entities != null && <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.65)' }}>{account.end_user_entities} entities</span>}
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <KpiMini label='Billable FTE'        value={billableFTE.toFixed(1)} accent='var(--teal)' />
        <KpiMini label='In-Scope Activities' value={activities.length}      accent='var(--amber)' />
        <KpiMini label='Live Automations'    value={automations.filter(a => a.status === 'Live').length} accent='var(--green)' />
        <KpiMini label='Cloud Resources'     value={estateRows.reduce((s, e) => s + e.quantity, 0).toLocaleString()} accent='var(--purple)' />
        <KpiMini label='Monthly Tickets'     value={totalTickets > 0 ? totalTickets.toLocaleString() : '—'} accent='var(--sky)' />
      </div>

      {/* Edit fields — compact horizontal row */}
      {editMode && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border-med)', borderRadius: 'var(--radius)', padding: '0.75rem 1rem', marginBottom: '0.75rem' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--txt-faint)', marginBottom: '0.55rem' }}>Edit Fields</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Coverage</div>
              <select value={editState.support_model || ''} onChange={e => onChange('support_model', e.target.value || null)} style={{ fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}>
                <option value=''>—</option><option value='24x7'>24x7</option><option value='8x5'>8x5</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Team Model</div>
              <select value={editState.team_model || ''} onChange={e => onChange('team_model', e.target.value || null)} style={{ fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }}>
                <option value=''>—</option><option value='Shared'>Shared</option><option value='Dedicated'>Dedicated</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>NOC</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                <input type='checkbox' checked={editState.noc_in_scope === true} onChange={e => onChange('noc_in_scope', e.target.checked)} />In-scope
              </label>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Project Activities</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                <input type='checkbox' checked={editState.has_project_activities === true} onChange={e => onChange('has_project_activities', e.target.checked)} />Yes
              </label>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Revenue / mo</div>
              <input type='number' min='0' step='100' value={editState.monthly_revenue ?? ''} onChange={e => onChange('monthly_revenue', e.target.value === '' ? null : parseFloat(e.target.value))} placeholder='0' style={{ width: 105, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>End User Entities</div>
              <input type='number' min='0' step='1' value={editState.end_user_entities ?? ''} onChange={e => onChange('end_user_entities', e.target.value === '' ? null : parseInt(e.target.value, 10))} placeholder='0' style={{ width: 78, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: '#f97316', marginBottom: '0.22rem' }}>AWS Accts</div>
              <input type='number' min='0' step='1' value={editState.aws_account_count ?? ''} onChange={e => onChange('aws_account_count', e.target.value === '' ? null : parseInt(e.target.value, 10))} placeholder='0' style={{ width: 68, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: '#7c3aed', marginBottom: '0.22rem' }}>Azure Accts</div>
              <input type='number' min='0' step='1' value={editState.azure_account_count ?? ''} onChange={e => onChange('azure_account_count', e.target.value === '' ? null : parseInt(e.target.value, 10))} placeholder='0' style={{ width: 68, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--txt)' }} />
            </div>
          </div>
        </div>
      )}

      {/* Bento grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>

        {/* Cloud Estate */}
        <div className='detail-section' style={{ margin: 0 }}>
          <div className='detail-section-header'>
            <span>Cloud Estate</span>
            {estateRows.length > 0 && <span style={{ fontSize: '0.66rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{estateRows.length} types</span>}
          </div>
          <div className='detail-section-body' style={{ maxHeight: 230, overflowY: 'auto' }}>
            {account.aws_account_count != null && (account.cloud_primary === 'AWS' || account.cloud_primary === 'Both') && (
              <div className='detail-row' style={{ marginBottom: '0.28rem', paddingBottom: '0.28rem', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.79rem', fontWeight: 600, color: '#f97316' }}>{'\u2601'} AWS Accounts</span>
                <span style={{ fontWeight: 700, color: '#f97316', fontSize: '0.85rem' }}>{account.aws_account_count}</span>
              </div>
            )}
            {account.azure_account_count != null && (account.cloud_primary === 'Azure' || account.cloud_primary === 'Both') && (
              <div className='detail-row' style={{ marginBottom: '0.28rem', paddingBottom: '0.28rem', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.79rem', fontWeight: 600, color: '#7c3aed' }}>{'\u2601'} Azure Accounts</span>
                <span style={{ fontWeight: 700, color: '#7c3aed', fontSize: '0.85rem' }}>{account.azure_account_count}</span>
              </div>
            )}
            {estateRows.length === 0 ? (
              <p className='detail-empty'>No cloud estate data.</p>
            ) : estateRows.map((e, i) => (
              <div key={i} className='detail-row'>
                <span style={{ fontSize: '0.79rem', color: 'var(--txt)', fontWeight: 500 }}>{e.resource_type_name || e.resource_type || e.type || 'Resource ' + (i + 1)}</span>
                <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.84rem' }}>{(e.quantity || 0).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Team Roster */}
        <div className='detail-section' style={{ margin: 0 }}>
          <div className='detail-section-header'>
            <span>Team Roster</span>
            <span style={{ fontSize: '0.66rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{billableResources.length}</span>
          </div>
          <div className='detail-section-body' style={{ maxHeight: 230, overflowY: 'auto' }}>
            {billableResources.length === 0 ? (
              <p className='detail-empty'>No resources assigned.</p>
            ) : billableResources.map((r, i) => (
              <div key={r.id || i} className='detail-row'>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.79rem', color: 'var(--txt)' }}>{r.name}</div>
                  <div style={{ fontSize: '0.69rem', color: 'var(--txt-muted)', marginTop: '0.05rem' }}>{[r.band, r.primary_skill, r.track].filter(Boolean).join(' \xb7 ')}</div>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--txt-muted)', flexShrink: 0 }}>{(r.allocation_fte || 0).toFixed(1)} FTE</span>
              </div>
            ))}
          </div>
        </div>

        {/* Activity Scope — full width */}
        {activities.length > 0 && (
          <div className='detail-section' style={{ margin: 0, gridColumn: '1 / -1' }}>
            <div className='detail-section-header'>
              <span>Activity Scope</span>
              <span style={{ fontSize: '0.66rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{activities.length}</span>
            </div>
            <div className='detail-section-body'>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '0.4rem', maxHeight: 210, overflowY: 'auto' }}>
                {Object.entries(actByCategory).sort().map(([cat, acts]) => (
                  <div key={cat} style={{ background: 'var(--surface3)', borderRadius: 6, padding: '0.45rem 0.65rem' }}>
                    <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--teal)', marginBottom: '0.28rem' }}>{cat} ({acts.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.12rem' }}>
                      {acts.map((a, i) => (
                        <span key={i} style={{ fontSize: '0.71rem', color: 'var(--txt-muted)', lineHeight: 1.3 }}>{a.name || a.activity_name || a.description}</span>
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
          <div className='detail-section' style={{ margin: 0 }}>
            <div className='detail-section-header'>
              <span>Ticket Breakdown</span>
              <span style={{ fontSize: '0.66rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{totalTickets.toLocaleString()} / mo</span>
            </div>
            <div className='detail-section-body'>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.35rem', marginBottom: '0.28rem', paddingBottom: '0.28rem', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.6rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--txt-faint)' }}>Type</span>
                <span style={{ fontSize: '0.6rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 52 }}>Vol/mo</span>
                <span style={{ fontSize: '0.6rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--txt-faint)', textAlign: 'right', minWidth: 52 }}>Hrs</span>
              </div>
              {tickets.filter(t => (t.volume_per_month || 0) > 0).map((t, i) => (
                <div key={t.ticket_type_id || i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '0.35rem', alignItems: 'center', marginBottom: '0.22rem' }}>
                  <span style={{ fontSize: '0.77rem', color: 'var(--txt)', fontWeight: 500 }}>{t.name}</span>
                  <span style={{ fontWeight: 700, color: 'var(--teal)', fontSize: '0.8rem', textAlign: 'right', minWidth: 52 }}>{(t.volume_per_month || 0).toLocaleString()}</span>
                  <span style={{ fontSize: '0.73rem', color: 'var(--txt-muted)', textAlign: 'right', minWidth: 52 }}>{(t.effort_hrs || 0).toFixed(1)} h</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Automations */}
        {automations.length > 0 && (
          <div className='detail-section' style={{ margin: 0 }}>
            <div className='detail-section-header'>
              <span>Automations</span>
              <span style={{ fontSize: '0.66rem', background: 'var(--surface3)', color: 'var(--txt-muted)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{automations.length}</span>
            </div>
            <div className='detail-section-body' style={{ maxHeight: 210, overflowY: 'auto' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(16,185,129,.12)', fg: '#059669' },
                  'In Build': { bg: 'rgba(251,191,36,.12)', fg: '#d97706' },
                  Planned:    { bg: 'rgba(99,102,241,.12)', fg: '#4f46e5' },
                  Retired:    { bg: 'var(--surface3)',      fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} className='detail-row' style={{ marginBottom: '0.28rem' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.77rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.67rem', color: 'var(--txt-muted)', marginTop: '0.06rem' }}>{[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' \xb7 ')}</div>
                    </div>
                    <span style={{ padding: '0.08rem 0.42rem', borderRadius: 20, fontSize: '0.62rem', fontWeight: 700, background: sc.bg, color: sc.fg, flexShrink: 0 }}>{a.status}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>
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

    </div>
  )
}
