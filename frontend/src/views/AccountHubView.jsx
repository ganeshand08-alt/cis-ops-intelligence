import React, { useState, useEffect, useCallback } from 'react'
import { Bar } from 'react-chartjs-2'
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend,
} from 'chart.js'
import { getAccounts, getAccountSummary, updateAccount, getResources, getCloudEstate, getActivities, getAutomations, getTickets } from '../api/client'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

// ─── Helpers ───────────────────────────────────────────────────────────────

function fmtUSD(n) {
  if (n == null) return '—'
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function inferCloud(typeName, fallback) {
  const n = (typeName || '').toLowerCase()
  if (n.includes('azure') || n.includes('aks') || n.includes('cosmos')) return 'Azure'
  if (n.includes('ec2') || n.includes('ecs') || n.includes('eks') || n.includes('lambda') ||
      n.includes('s3') || n.includes('rds') || n.includes('dynamo') || n.includes('cloudfront') ||
      n.includes('sqs') || n.includes('sns') || n.includes('elasti')) return 'AWS'
  return fallback === 'Azure' ? 'Azure' : 'AWS'
}

function StatusBadge({ status }) {
  const map = {
    Active:   { bg: 'rgba(82,212,138,.14)', fg: '#52d48a' },
    Inactive: { bg: 'rgba(255,248,244,0.06)', fg: 'var(--txt-muted)' },
    Prospect: { bg: 'rgba(200,137,60,0.14)', fg: '#DCA563' },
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
    Azure: { bg: 'rgba(91,143,224,.12)', fg: 'var(--blue)' },
    Both:  { bg: 'rgba(200,137,60,.12)', fg: '#DCA563' },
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
      background: model === '24x7' ? 'rgba(224,87,87,.14)' : 'rgba(91,143,224,.14)',
      color: model === '24x7' ? 'var(--red)' : 'var(--blue)',
    }}>{model}</span>
  )
}

function KpiMini({ label, value, accent }) {
  return (
    <div className="glass" style={{
      display: 'flex', flexDirection: 'column', gap: '0.12rem',
      borderTop: `3px solid ${accent || 'var(--coral)'}`,
      padding: '0.55rem 0.85rem',
    }}>
      <span style={{ fontSize: '0.61rem', fontWeight: 600, color: accent || 'var(--coral)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--txt)' }}>{value ?? '—'}</span>
    </div>
  )
}

// ─── AccountListPanel ──────────────────────────────────────────────────────

function AccountListPanel({ accounts, selectedId, onSelect, loading }) {
  return (
    <div style={{
      width: 220, minWidth: 220, maxWidth: 220,
      borderRight: '1px solid var(--border)',
      display: 'flex', flexDirection: 'column',
      background: 'rgba(255,248,244,0.04)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      height: '100%', overflow: 'hidden',
    }}>
      <div style={{
        padding: '0.7rem 0.95rem 0.55rem',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0,
      }}>
        <span style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--txt)' }}>Accounts</span>
        <span style={{
          fontSize: '0.65rem', fontWeight: 700,
          background: 'var(--coral-dim)', color: 'var(--coral)',
          padding: '0.08rem 0.42rem', borderRadius: 20,
        }}>{accounts.length}</span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '0.3rem 0.4rem' }}>
        {loading ? (
          <div style={{ padding: '0.75rem', color: 'var(--txt-muted)', fontSize: '0.78rem' }}>Loading...</div>
        ) : accounts.length === 0 ? (
          <div style={{ padding: '0.75rem', color: 'var(--txt-muted)', fontSize: '0.78rem' }}>No accounts found.</div>
        ) : accounts.map(acc => {
          const isSelected = acc.id === selectedId
          return (
            <div
              key={acc.id}
              onClick={() => onSelect(acc.id)}
              style={{
                padding: '0.5rem 0.7rem',
                borderRadius: 'var(--radius)',
                marginBottom: '0.15rem',
                cursor: 'pointer',
                background: isSelected ? 'var(--coral-dim)' : 'transparent',
                borderLeft: isSelected ? '3px solid var(--coral)' : '3px solid transparent',
                borderBottom: '1px solid var(--border)',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'rgba(255,248,244,0.04)' }}
              onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
            >
              <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--txt)', marginBottom: '0.22rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{acc.name}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.22rem', alignItems: 'center' }}>
                <StatusBadge status={acc.status} />
                <CloudPill cloud={acc.cloud_primary} />
                {acc.support_model && <SupportBadge model={acc.support_model} />}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Cloud Estate Visual ───────────────────────────────────────────────────

function CloudEstateSection({ account, estateRows }) {
  const cloudPrimary = account.cloud_primary || 'AWS'
  const awsRows   = estateRows.filter(e => inferCloud(e.resource_type_name || e.resource_type, cloudPrimary) === 'AWS')
  const azureRows = estateRows.filter(e => inferCloud(e.resource_type_name || e.resource_type, cloudPrimary) === 'Azure')
  const awsTotal   = awsRows.reduce((s, e) => s + (e.quantity || 0), 0)
  const azureTotal = azureRows.reduce((s, e) => s + (e.quantity || 0), 0)
  const showAWS   = cloudPrimary === 'AWS'   || cloudPrimary === 'Both'
  const showAzure = cloudPrimary === 'Azure' || cloudPrimary === 'Both'

  const barData = {
    labels: estateRows.map(e => e.resource_type_name || e.resource_type || 'Resource'),
    datasets: [{
      data: estateRows.map(e => e.quantity || 0),
      backgroundColor: estateRows.map(e =>
        inferCloud(e.resource_type_name || e.resource_type, cloudPrimary) === 'Azure'
          ? 'rgba(91,143,224,0.75)' : 'rgba(249,115,22,0.75)'
      ),
      borderRadius: 3,
      borderSkipped: false,
    }],
  }

  const barOpts = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ` ${ctx.raw.toLocaleString()} resources` } },
    },
    scales: {
      x: { grid: { color: 'rgba(255,248,244,0.05)' }, ticks: { font: { size: 10 }, color: 'var(--txt-faint)' } },
      y: { grid: { display: false }, ticks: { font: { size: 10 }, color: 'var(--txt-muted)' } },
    },
  }

  return (
    <div className="glass" style={{ margin: 0, borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
      <div style={{
        padding: '0.65rem 0.9rem',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: '0.5rem',
        fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)',
      }}>
        <span>Cloud Estate</span>
        {estateRows.length > 0 && (
          <span style={{ fontSize: '0.66rem', background: 'var(--coral-dim)', color: 'var(--coral)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{estateRows.length} types</span>
        )}
      </div>
      <div style={{ padding: '0.7rem 0.9rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
          {showAWS && (
            <div style={{
              flex: 1, borderRadius: 8, padding: '0.6rem 0.8rem',
              background: 'rgba(249,115,22,0.07)', border: '1px solid rgba(249,115,22,0.2)',
            }}>
              <div style={{ fontSize: '0.61rem', fontWeight: 700, color: '#f97316', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>AWS</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f97316', lineHeight: 1 }}>{awsTotal.toLocaleString()}</div>
              <div style={{ fontSize: '0.6rem', color: 'rgba(249,115,22,0.65)', marginTop: '0.08rem' }}>resources</div>
              {account.aws_account_count != null && (
                <div style={{ marginTop: '0.3rem', fontSize: '0.68rem', fontWeight: 600, color: '#f97316', borderTop: '1px solid rgba(249,115,22,0.18)', paddingTop: '0.25rem' }}>{account.aws_account_count} accounts</div>
              )}
            </div>
          )}
          {showAzure && (
            <div style={{
              flex: 1, borderRadius: 8, padding: '0.6rem 0.8rem',
              background: 'rgba(91,143,224,0.07)', border: '1px solid rgba(91,143,224,0.2)',
            }}>
              <div style={{ fontSize: '0.61rem', fontWeight: 700, color: 'var(--blue)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>Azure</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--blue)', lineHeight: 1 }}>{azureTotal.toLocaleString()}</div>
              <div style={{ fontSize: '0.6rem', color: 'rgba(91,143,224,0.65)', marginTop: '0.08rem' }}>resources</div>
              {account.azure_account_count != null && (
                <div style={{ marginTop: '0.3rem', fontSize: '0.68rem', fontWeight: 600, color: 'var(--blue)', borderTop: '1px solid rgba(91,143,224,0.18)', paddingTop: '0.25rem' }}>{account.azure_account_count} accounts</div>
              )}
            </div>
          )}
        </div>
        {estateRows.length === 0 ? (
          <p style={{ fontSize: '0.8rem', color: 'var(--txt-faint)', padding: '1rem 0', textAlign: 'center' }}>No cloud estate data.</p>
        ) : (
          <div style={{ height: Math.min(estateRows.length * 26 + 20, 200) }}>
            <Bar data={barData} options={barOpts} />
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Ticket Chart ─────────────────────────────────────────────────────────

function TicketChartSection({ tickets, totalTickets }) {
  const ticketRows = tickets.filter(t => (t.volume_per_month || 0) > 0)
  const palette = ['#E07055','#C8893C','#DCA563','#F08872','#B54F3A','#e05757','#5b8fe0','#52d48a']

  const chartData = {
    labels: ticketRows.map(t => t.name),
    datasets: [{
      data: ticketRows.map(t => t.volume_per_month || 0),
      backgroundColor: ticketRows.map((_, i) => palette[i % palette.length]),
      borderRadius: 3,
      borderSkipped: false,
    }],
  }

  const chartOpts = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ` ${ctx.raw.toLocaleString()} / mo` } },
    },
    scales: {
      x: { grid: { color: 'rgba(255,248,244,0.05)' }, ticks: { font: { size: 10 }, color: 'var(--txt-faint)' } },
      y: { grid: { display: false }, ticks: { font: { size: 10 }, color: 'var(--txt-muted)' } },
    },
  }

  return (
    <div className="glass" style={{ margin: 0, borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
      <div style={{
        padding: '0.65rem 0.9rem',
        borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: '0.5rem',
        fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)',
      }}>
        <span>Ticket Breakdown</span>
        <span style={{ fontSize: '0.66rem', background: 'var(--coral-dim)', color: 'var(--coral)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{totalTickets.toLocaleString()} / mo</span>
      </div>
      <div style={{ padding: '0.7rem 0.9rem' }}>
        {ticketRows.length === 0 ? (
          <p style={{ fontSize: '0.8rem', color: 'var(--txt-faint)', padding: '1rem 0', textAlign: 'center' }}>No ticket data.</p>
        ) : (
          <div style={{ height: Math.min(ticketRows.length * 30 + 20, 200) }}>
            <Bar data={chartData} options={chartOpts} />
          </div>
        )}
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
  const hasTickets = tickets.some(t => (t.volume_per_month || 0) > 0)

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '0.85rem 1rem', background: 'var(--bg)' }}>

      {/* Hero */}
      <div className="hero-glass" style={{ padding: '0.85rem 1rem', marginBottom: '0.75rem' }}>
        <div className="orb-coral" style={{ position: 'absolute', width: '200px', height: '200px', top: '-60px', right: '-30px', opacity: 0.45 }} />
        <div className="orb-amber" style={{ position: 'absolute', width: '140px', height: '140px', bottom: '-40px', left: '20px', opacity: 0.35 }} />
        <div style={{ position: 'relative', zIndex: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div className="glass-coral" style={{
              width: 36, height: 36, flexShrink: 0,
              display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: '1rem', fontWeight: 800, color: 'var(--coral-light)',
            }}>
              {account.name?.[0]?.toUpperCase() || '?'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span className="gradient-text" style={{ fontWeight: 700, fontSize: '0.95rem' }}>{account.name}</span>
                <span style={{ padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.66rem', fontWeight: 600, background: 'rgba(255,248,244,0.10)', color: 'var(--txt-muted)', border: '1px solid var(--border)' }}>{account.status}</span>
                <span style={{ padding: '0.1rem 0.5rem', borderRadius: 20, fontSize: '0.66rem', fontWeight: 600, background: 'rgba(255,248,244,0.07)', color: 'var(--txt-muted)', border: '1px solid var(--border)' }}>{'☁'} {account.cloud_primary || 'Unknown'}</span>
                {editMode ? (
                  <div style={{ display: 'flex', gap: '0.35rem', marginLeft: 'auto' }}>
                    <button className='btn btn-teal' onClick={saveEdit} disabled={saving} style={{ fontSize: '0.72rem', padding: '0.22rem 0.7rem', background: 'var(--coral)', boxShadow: '0 2px 8px var(--coral-glow)' }}>{saving ? 'Saving…' : 'Save'}</button>
                    <button className='btn btn-ghost' onClick={cancelEdit} style={{ fontSize: '0.72rem', padding: '0.22rem 0.7rem' }}>Cancel</button>
                  </div>
                ) : (
                  <button className='btn btn-ghost' onClick={startEdit} style={{ marginLeft: 'auto', fontSize: '0.7rem', padding: '0.22rem 0.7rem' }}>Edit</button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.55rem', marginTop: '0.3rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {account.support_model && <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '0.08rem 0.42rem', borderRadius: 20, background: account.support_model === '24x7' ? 'rgba(224,87,87,.25)' : 'rgba(91,143,224,.25)', color: account.support_model === '24x7' ? 'var(--red)' : 'var(--blue)' }}>{account.support_model}</span>}
                {account.team_model && <span style={{ fontSize: '0.64rem', color: 'var(--txt-muted)', fontWeight: 500 }}>{account.team_model} team</span>}
                {account.noc_in_scope != null && <span style={{ fontSize: '0.64rem', color: 'var(--txt-faint)' }}>NOC {account.noc_in_scope ? 'in-scope' : 'external'}</span>}
                {account.monthly_revenue != null && <span style={{ fontSize: '0.64rem', color: 'var(--coral-light)', fontWeight: 600 }}>{fmtUSD(account.monthly_revenue)}/mo</span>}
                {account.end_user_entities != null && <span style={{ fontSize: '0.64rem', color: 'var(--txt-faint)' }}>{account.end_user_entities} entities</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <KpiMini label='Billable FTE'        value={billableFTE.toFixed(1)} accent='var(--coral)' />
        <KpiMini label='In-Scope Activities' value={activities.length}      accent='var(--amber-brand)' />
        <KpiMini label='Live Automations'    value={automations.filter(a => a.status === 'Live').length} accent='var(--green)' />
        <KpiMini label='Cloud Resources'     value={estateRows.reduce((s, e) => s + e.quantity, 0).toLocaleString()} accent='var(--blue)' />
        <KpiMini label='Monthly Tickets'     value={totalTickets > 0 ? totalTickets.toLocaleString() : '—'} accent='var(--amber-light-brand)' />
      </div>

      {/* Edit panel */}
      {editMode && (
        <div className="glass" style={{ borderRadius: 'var(--radius-lg)', padding: '0.75rem 1rem', marginBottom: '0.75rem' }}>
          <div style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--txt-faint)', marginBottom: '0.55rem' }}>Edit Fields</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Coverage</div>
              <select value={editState.support_model || ''} onChange={e => onChange('support_model', e.target.value || null)} style={{ fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'rgba(255,248,244,0.05)', color: 'var(--txt)' }}>
                <option value=''>—</option><option value='24x7'>24x7</option><option value='8x5'>8x5</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Team Model</div>
              <select value={editState.team_model || ''} onChange={e => onChange('team_model', e.target.value || null)} style={{ fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'rgba(255,248,244,0.05)', color: 'var(--txt)' }}>
                <option value=''>—</option><option value='Shared'>Shared</option><option value='Dedicated'>Dedicated</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>NOC</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem', cursor: 'pointer', color: 'var(--txt)' }}>
                <input type='checkbox' checked={editState.noc_in_scope === true} onChange={e => onChange('noc_in_scope', e.target.checked)} />In-scope
              </label>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Project Activities</div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem', cursor: 'pointer', color: 'var(--txt)' }}>
                <input type='checkbox' checked={editState.has_project_activities === true} onChange={e => onChange('has_project_activities', e.target.checked)} />Yes
              </label>
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>Revenue / mo</div>
              <input type='number' min='0' step='100' value={editState.monthly_revenue ?? ''} onChange={e => onChange('monthly_revenue', e.target.value === '' ? null : parseFloat(e.target.value))} placeholder='0' style={{ width: 105, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'rgba(255,248,244,0.05)', color: 'var(--txt)' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--txt-faint)', marginBottom: '0.22rem' }}>End User Entities</div>
              <input type='number' min='0' step='1' value={editState.end_user_entities ?? ''} onChange={e => onChange('end_user_entities', e.target.value === '' ? null : parseInt(e.target.value, 10))} placeholder='0' style={{ width: 78, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'rgba(255,248,244,0.05)', color: 'var(--txt)' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: '#f97316', marginBottom: '0.22rem' }}>AWS Accts</div>
              <input type='number' min='0' step='1' value={editState.aws_account_count ?? ''} onChange={e => onChange('aws_account_count', e.target.value === '' ? null : parseInt(e.target.value, 10))} placeholder='0' style={{ width: 68, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'rgba(255,248,244,0.05)', color: 'var(--txt)' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.61rem', fontWeight: 600, color: 'var(--blue)', marginBottom: '0.22rem' }}>Azure Accts</div>
              <input type='number' min='0' step='1' value={editState.azure_account_count ?? ''} onChange={e => onChange('azure_account_count', e.target.value === '' ? null : parseInt(e.target.value, 10))} placeholder='0' style={{ width: 68, fontSize: '0.76rem', padding: '0.18rem 0.4rem', borderRadius: 5, border: '1px solid var(--border)', background: 'rgba(255,248,244,0.05)', color: 'var(--txt)' }} />
            </div>
          </div>
        </div>
      )}

      {/* Bento grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>

        {/* Cloud Estate */}
        <CloudEstateSection account={account} estateRows={estateRows} />

        {/* Team Roster */}
        <div className="glass" style={{ margin: 0, borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <div style={{
            padding: '0.65rem 0.9rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)',
          }}>
            <span>Team Roster</span>
            <span style={{ fontSize: '0.66rem', background: 'var(--coral-dim)', color: 'var(--coral)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{billableResources.length}</span>
          </div>
          <div style={{ maxHeight: 280, overflowY: 'auto', padding: '0.5rem 0.9rem' }}>
            {billableResources.length === 0 ? (
              <p style={{ fontSize: '0.8rem', color: 'var(--txt-faint)', padding: '1rem 0', textAlign: 'center' }}>No resources assigned.</p>
            ) : billableResources.map((r, i) => (
              <div key={r.id || i} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '0.45rem 0', borderBottom: '1px solid var(--border)', fontSize: '0.82rem',
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.79rem', color: 'var(--txt)' }}>{r.name}</div>
                  <div style={{ fontSize: '0.69rem', color: 'var(--txt-muted)', marginTop: '0.05rem' }}>{[r.band, r.primary_skill, r.track].filter(Boolean).join(' · ')}</div>
                </div>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--txt-muted)', flexShrink: 0 }}>{(r.allocation_fte || 0).toFixed(1)} FTE</span>
              </div>
            ))}
          </div>
        </div>

        {/* Activity Scope — category pills, full width */}
        {activities.length > 0 && (
          <div className="glass" style={{ margin: 0, gridColumn: '1 / -1', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <div style={{
              padding: '0.65rem 0.9rem',
              borderBottom: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', gap: '0.5rem',
              fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)',
            }}>
              <span>Activity Scope</span>
              <span style={{ fontSize: '0.66rem', background: 'var(--coral-dim)', color: 'var(--coral)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{activities.length} activities</span>
            </div>
            <div style={{ padding: '0.75rem 1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {Object.entries(actByCategory).sort().map(([cat, acts]) => (
                  <span key={cat} style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                    padding: '0.3rem 0.65rem', borderRadius: 20,
                    background: 'var(--coral-dim)', border: '1px solid rgba(224,112,85,0.20)',
                    fontSize: '0.75rem', fontWeight: 600, color: 'var(--coral)',
                  }}>
                    {cat}
                    <span style={{
                      background: 'var(--coral)', color: '#fff', borderRadius: 20,
                      padding: '0.02rem 0.38rem', fontSize: '0.63rem', fontWeight: 700,
                    }}>{acts.length}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Ticket Breakdown — chart */}
        {hasTickets && (
          <TicketChartSection tickets={tickets} totalTickets={totalTickets} />
        )}

        {/* Automations */}
        {automations.length > 0 && (
          <div className="glass" style={{ margin: 0, borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <div style={{
              padding: '0.65rem 0.9rem',
              borderBottom: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', gap: '0.5rem',
              fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)',
            }}>
              <span>Automations</span>
              <span style={{ fontSize: '0.66rem', background: 'var(--coral-dim)', color: 'var(--coral)', padding: '0.08rem 0.45rem', borderRadius: 20, fontWeight: 600 }}>{automations.length}</span>
            </div>
            <div style={{ maxHeight: 260, overflowY: 'auto', padding: '0.5rem 0.9rem' }}>
              {automations.map((a, i) => {
                const statusColors = {
                  Live:       { bg: 'rgba(82,212,138,.14)', fg: 'var(--green)' },
                  'In Build': { bg: 'rgba(200,137,60,.14)', fg: '#DCA563' },
                  Planned:    { bg: 'rgba(91,143,224,.14)', fg: 'var(--blue)' },
                  Retired:    { bg: 'rgba(255,248,244,0.06)', fg: 'var(--txt-muted)' },
                }
                const sc = statusColors[a.status] || statusColors.Planned
                return (
                  <div key={a.id || i} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '0.45rem 0', borderBottom: '1px solid var(--border)',
                    marginBottom: '0.28rem', fontSize: '0.82rem',
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.77rem', color: 'var(--txt)' }}>{a.name}</div>
                      <div style={{ fontSize: '0.67rem', color: 'var(--txt-muted)', marginTop: '0.06rem' }}>{[a.automation_type, a.tool_tech, a.domain].filter(Boolean).join(' · ')}</div>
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
      flexDirection: 'column',
      height: 'calc(100vh - var(--header-h, 56px))',
      overflow: 'hidden',
      background: 'var(--bg)',
    }}>
      {/* Hero banner */}
      <div className="hero-glass" style={{ margin: '0.75rem 0.75rem 0', padding: '1rem 1.25rem', flexShrink: 0 }}>
        <div className="orb-coral" style={{ position: 'absolute', width: '18rem', height: '18rem', top: '-5rem', right: '-3rem', opacity: 0.5 }} />
        <div className="orb-amber" style={{ position: 'absolute', width: '13rem', height: '13rem', bottom: '-4rem', left: '1.5rem', opacity: 0.4 }} />
        <div style={{ position: 'relative', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="glass-coral" style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem', flexShrink: 0 }}>&#127962;</div>
            <div>
              <h1 className="gradient-text" style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0 }}>Account Hub</h1>
              <p style={{ color: 'var(--txt-muted)', fontSize: '0.8rem', marginTop: '0.15rem' }}>Manage client accounts and operational details</p>
            </div>
          </div>
        </div>
      </div>

      {/* Dual-panel area */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', margin: '0.6rem 0.75rem 0.75rem' }}>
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
    </div>
  )
}
