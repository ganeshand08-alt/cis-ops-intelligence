import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import {
  getAccounts,
  getResources,
  getCloudEstate,
  getTickets,
  getActivities,
  getAutomations,
} from '../api/client.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend)

// ─── Helpers ───────────────────────────────────────────────────────────────
function KpiMini({ label, value, sub, accent }) {
  return (
    <div className="glass" style={{
      borderRadius: 'var(--radius-lg)',
      padding: '0.9rem 1rem',
      display: 'flex', flexDirection: 'column', gap: '0.25rem',
      borderTop: `3px solid ${accent || 'var(--coral)'}`,
    }}>
      <span style={{ fontSize: '0.7rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: accent || 'var(--coral)' }}>{label}</span>
      <span style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--txt)' }}>{value ?? '—'}</span>
      {sub && <span style={{ fontSize: '0.7rem', color: 'var(--txt-faint)' }}>{sub}</span>}
    </div>
  )
}

function SectionHeader({ title, count }) {
  return (
    <div style={{
      padding: '0.85rem 1.25rem',
      background: 'rgba(255,248,244,0.03)',
      borderBottom: '1px solid var(--border)',
      fontSize: '0.82rem', fontWeight: 600, color: 'var(--txt)',
      display: 'flex', alignItems: 'center', gap: '0.5rem',
    }}>
      <span>{title}</span>
      {count != null && (
        <span style={{
          fontSize: '0.7rem',
          background: 'var(--coral-dim)',
          color: 'var(--coral)',
          padding: '0.15rem 0.55rem',
          borderRadius: 20,
          fontWeight: 600,
        }}>
          {count}
        </span>
      )}
    </div>
  )
}

function StatusPill({ status, onHero }) {
  if (onHero) {
    const dot = status === 'Active' ? '🟢' : status === 'Live' ? '🟢' : '🟡'
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
        padding: '0.2rem 0.7rem', borderRadius: 20,
        fontSize: '0.72rem', fontWeight: 600,
        background: 'rgba(255,248,244,0.10)',
        color: 'var(--txt-muted)',
        border: '1px solid var(--border)',
      }}>{dot} {status}</span>
    )
  }
  const colours = {
    Live:       { bg: 'rgba(82,212,138,.14)', fg: 'var(--green)' },
    'In Build': { bg: 'rgba(91,143,224,.14)', fg: 'var(--blue)' },
    Planned:    { bg: 'rgba(200,137,60,.14)',  fg: '#DCA563' },
    Active:     { bg: 'rgba(82,212,138,.14)', fg: 'var(--green)' },
    Inactive:   { bg: 'rgba(255,248,244,0.06)', fg: 'var(--txt-muted)' },
  }
  const c = colours[status] || { bg: 'rgba(255,248,244,0.06)', fg: 'var(--txt-muted)' }
  return (
    <span style={{
      display: 'inline-block', padding: '0.15rem 0.55rem', borderRadius: 20,
      fontSize: '0.7rem', fontWeight: 600, background: c.bg, color: c.fg,
    }}>{status}</span>
  )
}

// ─── Main component ────────────────────────────────────────────────────────
export default function AccountDetail() {
  const { id }       = useParams()
  const navigate     = useNavigate()
  const { showToast } = useToast()

  const [loading,     setLoading]     = useState(true)
  const [error,       setError]       = useState(null)
  const [account,     setAccount]     = useState(null)
  const [resources,   setResources]   = useState([])
  const [estate,      setEstate]      = useState([])
  const [tickets,     setTickets]     = useState([])
  const [activities,  setActivities]  = useState([])
  const [automations, setAutomations] = useState([])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const accountId = parseInt(id, 10)
      const [accRes, resRes, estateRes, ticketRes, actRes, autoRes] = await Promise.allSettled([
        getAccounts(),
        getResources({ account_id: accountId }),
        getCloudEstate(accountId),
        getTickets(accountId),
        getActivities({ account_id: accountId, in_scope: true }),
        getAutomations({ account_id: accountId }),
      ])

      // Find the account from the accounts list
      if (accRes.status === 'fulfilled') {
        const found = (accRes.value.data || []).find(a => a.id === accountId)
        if (!found) { setError('Account not found'); return }
        setAccount(found)
      }

      if (resRes.status === 'fulfilled') setResources(resRes.value.data || [])
      if (estateRes.status === 'fulfilled') setEstate(estateRes.value.data || [])
      if (ticketRes.status === 'fulfilled') setTickets(ticketRes.value.data || [])
      if (actRes.status === 'fulfilled') setActivities((actRes.value.data || []).filter(a => a.in_scope))
      if (autoRes.status === 'fulfilled') setAutomations(autoRes.value.data || [])
    } catch (err) {
      setError(err.message)
      showToast('Failed to load account: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  if (loading) return <LoadingSpinner message="Loading account detail…" />
  if (error || !account) return (
    <div className="view animate-fade-in">
      <div className="error-state">
        <span className="error-icon">!</span>
        <p>{error || 'Account not found'}</p>
        <button className="btn btn-teal" onClick={() => navigate('/')}>← Back to Overview</button>
      </div>
    </div>
  )

  // ── Derived ────────────────────────────────────────────────────────────────
  // `activities` is already filtered to in_scope=true from the API call
  const inScopeActivities = activities
  const billableResources = resources.filter(r => !r.is_customer_side)
  const billableFTE       = billableResources.reduce((s, r) => s + (r.allocation_fte || 0), 0)
  const totalFTE          = billableFTE
  const totalTickets      = tickets.reduce((s, t) => s + (t.volume || 0), 0)
  const totalEffortFTE    = tickets.reduce((s, t) => s + ((t.volume || 0) * (t.effort_hrs || 0)), 0) / 160

  // Cloud estate — non-zero rows sorted by quantity desc
  const estateRows = (Array.isArray(estate) ? estate : [])
    .filter(e => (e.quantity || 0) > 0)
    .sort((a, b) => (b.quantity || 0) - (a.quantity || 0))

  // Total managed resources (sum of quantities)
  const totalResources = estate.reduce((s, e) => s + (e.quantity || 0), 0)

  // Ticket chart — coral/amber palette
  const ticketChartData = tickets.length > 0 ? {
    labels: tickets.map(t => t.ticket_type),
    datasets: [{
      label: 'Volume',
      data: tickets.map(t => t.volume || 0),
      backgroundColor: 'rgba(224,112,85,0.75)',
      borderRadius: 4,
      borderSkipped: false,
    }],
  } : null

  const ticketChartOpts = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: { enabled: true } },
    scales: {
      x: {
        ticks: { color: 'var(--txt-muted)', font: { size: 10 }, maxRotation: 45 },
        grid: { color: 'rgba(255,248,244,0.05)' },
      },
      y: {
        ticks: { color: 'var(--txt-muted)', font: { size: 11 } },
        grid: { color: 'rgba(255,248,244,0.05)' },
        beginAtZero: true,
      },
    },
  }

  // Activities grouped by category
  const actByCategory = inScopeActivities.reduce((acc, a) => {
    const cat = a.category_name || 'Other'
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(a)
    return acc
  }, {})

  return (
    <div className="view animate-fade-in">

      {/* ── Back nav ──────────────────────────────────────────────────── */}
      <button
        className="btn btn-ghost"
        onClick={() => navigate('/')}
        style={{ marginBottom: '1rem', alignSelf: 'flex-start', fontSize: '0.82rem' }}
      >
        ← Practice Overview
      </button>

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div className="hero-glass" style={{ padding: '1.5rem 2rem', marginBottom: '1.5rem' }}>
        <div className="orb-coral" style={{ position: 'absolute', width: '20rem', height: '20rem', top: '-6rem', right: '-4rem', opacity: 0.45 }} />
        <div className="orb-amber" style={{ position: 'absolute', width: '15rem', height: '15rem', bottom: '-5rem', left: '1rem', opacity: 0.35 }} />
        <div style={{ position: 'relative', zIndex: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
            <div className="glass-coral" style={{
              width: 56, height: 56, borderRadius: 16, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.5rem', fontWeight: 800, color: 'var(--coral-light)',
            }}>
              {account.name?.[0]?.toUpperCase() || '?'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <h2 className="gradient-text" style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0 }}>{account.name}</h2>
                <StatusPill status={account.status} onHero />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem', alignItems: 'center' }}>
                <CloudPlatformPills account={account} estate={estate} onHero />
                {account.contract_type && (
                  <span className="glass-sm" style={{ padding: '0.2rem 0.65rem', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600, color: 'var(--txt-muted)' }}>
                    {account.contract_type}
                  </span>
                )}
                {account.notes && (
                  <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', fontStyle: 'italic' }}>
                    {account.notes}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span className="glass-sm" style={{ padding: '0.2rem 0.7rem', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600, color: 'var(--txt-muted)' }}>
              {account.status}
            </span>
          </div>
        </div>
      </div>

      {/* ── Support Model Strip ───────────────────────────────────────── */}
      {(account.support_model || account.noc_in_scope != null || account.has_project_activities != null ||
        account.team_model || account.monthly_revenue != null || account.end_user_entities != null) && (
        <div className="glass-coral" style={{
          borderRadius: 'var(--radius-lg)',
          padding: '1rem 1.25rem',
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '1.5rem',
          alignItems: 'center',
        }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--coral)', marginRight: '0.5rem' }}>Support Model</div>
          {account.support_model && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>Coverage</span>
              <span style={{
                padding: '0.15rem 0.6rem', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700,
                background: account.support_model === '24x7' ? 'rgba(224,87,87,.20)' : 'rgba(91,143,224,.20)',
                color: account.support_model === '24x7' ? 'var(--red)' : 'var(--blue)',
              }}>{account.support_model}</span>
            </div>
          )}
          {account.noc_in_scope != null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>NOC</span>
              <span style={{
                padding: '0.15rem 0.6rem', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600,
                background: account.noc_in_scope ? 'var(--coral-dim)' : 'rgba(255,248,244,0.06)',
                color: account.noc_in_scope ? 'var(--coral)' : 'var(--txt-muted)',
              }}>{account.noc_in_scope ? 'In-scope' : 'External team'}</span>
            </div>
          )}
          {account.has_project_activities != null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>Project Activities</span>
              <span style={{
                padding: '0.15rem 0.6rem', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600,
                background: account.has_project_activities ? 'rgba(82,212,138,.14)' : 'rgba(255,248,244,0.06)',
                color: account.has_project_activities ? 'var(--green)' : 'var(--txt-muted)',
              }}>{account.has_project_activities ? 'Yes' : 'No'}</span>
            </div>
          )}
          {account.team_model && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>Team Model</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--txt)' }}>{account.team_model}</span>
            </div>
          )}
          {account.monthly_revenue != null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>Monthly Revenue</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--coral-light)' }}>
                ${account.monthly_revenue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </span>
            </div>
          )}
          {account.end_user_entities != null && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)', fontWeight: 500 }}>End User Entities</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--txt)' }}>{account.end_user_entities}</span>
            </div>
          )}
        </div>
      )}

      {/* ── KPI mini-grid ─────────────────────────────────────────────── */}
      <div className="kpi-mini-grid" style={{ marginBottom: '1.5rem' }}>
        <KpiMini label="Billable FTE" value={totalFTE.toFixed(1)} sub={`${billableResources.length} resources`} accent="var(--coral)" />
        <KpiMini label="Activities in Scope" value={account.activities ?? inScopeActivities.length} sub="of all defined activities" accent="var(--amber-brand)" />
        <KpiMini label="Automations Live" value={account.automations ?? automations.filter(a => a.status === 'Live').length} sub="active automations" accent="var(--green)" />
        <KpiMini label="Cloud Resources" value={(account.cloud_resources ?? estateRows.reduce((s, e) => s + e.quantity, 0)).toLocaleString()} sub="managed assets" accent="var(--blue)" />
        <KpiMini label="Monthly Tickets" value={totalTickets > 0 ? totalTickets.toLocaleString() : '—'} sub={totalTickets > 0 ? `≈ ${totalEffortFTE.toFixed(1)} FTE effort` : 'No ticket data'} accent="var(--amber-light-brand)" />
        <KpiMini
          label="Resources / FTE"
          value={billableFTE > 0 ? (totalResources / billableFTE).toFixed(1) : '—'}
          sub="cloud assets per FTE"
          accent="var(--blue)"
        />
      </div>

      {/* ── Detail grid ───────────────────────────────────────────────── */}
      <div className="detail-grid">

        {/* Automations */}
        <div className="glass" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <SectionHeader title="Automations" count={automations.length} />
          <div className="detail-section-body">
            {automations.length === 0 ? (
              <p className="detail-empty">No automations recorded for this account.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Name', 'Type', 'Status', 'Linked Activities'].map(col => (
                      <th key={col} style={{
                        padding: '0.5rem 0.75rem',
                        textAlign: 'left',
                        fontSize: '0.67rem',
                        fontWeight: 600,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: 'var(--txt-muted)',
                        borderBottom: '1px solid var(--border)',
                      }}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {automations.map((auto, i) => (
                    <tr key={auto.id || i} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: 'var(--txt)', fontSize: '0.82rem' }}>
                        {auto.name}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.8rem', color: 'var(--txt-muted)' }}>
                        {auto.tool_tech || auto.domain || '—'}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <StatusPill status={auto.status || 'Unknown'} />
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
                        {auto.linked_activities != null ? auto.linked_activities.length : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Cloud Estate */}
        <div className="glass" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <SectionHeader title="Cloud Estate" count={estateRows.length > 0 ? estateRows.length + ' types' : undefined} />
          <div className="detail-section-body">
            {(account.aws_account_count != null && (account.cloud_primary === 'AWS' || account.cloud_primary === 'Both')) && (
              <div className="detail-row" style={{ marginBottom: '0.35rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f97316' }}>☁ AWS Accounts managed</span>
                <span style={{ fontWeight: 700, color: '#f97316', fontSize: '0.9rem' }}>{account.aws_account_count}</span>
              </div>
            )}
            {(account.azure_account_count != null && (account.cloud_primary === 'Azure' || account.cloud_primary === 'Both')) && (
              <div className="detail-row" style={{ marginBottom: '0.35rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--blue)' }}>☁ Azure Accounts managed</span>
                <span style={{ fontWeight: 700, color: 'var(--blue)', fontSize: '0.9rem' }}>{account.azure_account_count}</span>
              </div>
            )}
            {estateRows.length === 0 ? (
              <p className="detail-empty">No cloud estate data for this account.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {estateRows.map((e, i) => (
                  <div key={i} className="detail-row">
                    <span style={{ fontSize: '0.82rem', color: 'var(--txt)', fontWeight: 500 }}>
                      {e.resource_type_name || e.resource_type || e.type || `Resource ${i + 1}`}
                    </span>
                    <span style={{
                      fontWeight: 700,
                      color: 'var(--coral)',
                      fontSize: '0.9rem',
                      fontFamily: 'var(--font-display)',
                    }}>
                      {(e.quantity || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Team Roster */}
        <div className="glass" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <SectionHeader title="Team Roster" count={billableResources.length} />
          <div className="detail-section-body">
            {billableResources.length === 0 ? (
              <p className="detail-empty">No resources assigned to this account.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {billableResources.map((r, i) => (
                  <div key={r.id || i} className="detail-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--txt)' }}>{r.name}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--txt-muted)', marginTop: '0.1rem' }}>
                        {[r.band, r.primary_skill, r.track].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: 'var(--txt-muted)',
                      fontFamily: 'var(--font-display)',
                    }}>
                      {(r.allocation_fte || 0).toFixed(1)} FTE
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Ticket Breakdown */}
        <div className="glass" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <SectionHeader title="Ticket Breakdown" count={tickets.length > 0 ? `${totalTickets} tickets` : undefined} />
          <div className="detail-section-body">
            {tickets.length === 0 ? (
              <p className="detail-empty">No ticket data — upload via Settings → Import → Ticket Data.</p>
            ) : (
              <>
                <div style={{ height: 180, marginBottom: '0.75rem' }}>
                  <Bar data={ticketChartData} options={ticketChartOpts} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                  {tickets
                    .filter(t => (t.volume || 0) > 0)
                    .sort((a, b) => (b.volume || 0) - (a.volume || 0))
                    .map((t, i) => {
                      const fteEst = ((t.volume || 0) * (t.effort_hrs || 0)) / 160
                      return (
                        <div key={i} className="detail-row">
                          <span style={{ fontSize: '0.79rem', color: 'var(--txt)' }}>{t.ticket_type}</span>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--coral)' }}>
                              {t.volume}
                            </span>
                            {t.effort_hrs > 0 && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--txt-muted)', marginLeft: '0.4rem' }}>
                                ≈ {fteEst.toFixed(2)} FTE
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Activities in Scope */}
        {inScopeActivities.length > 0 && (
          <div className="glass" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden', gridColumn: '1 / -1' }}>
            <SectionHeader title="Activities in Scope" count={inScopeActivities.length} />
            <div className="detail-section-body">
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: '0.5rem',
              }}>
                {Object.entries(actByCategory).sort().map(([cat, acts]) => (
                  <div key={cat} className="glass-sm" style={{
                    borderRadius: 'var(--radius-lg)',
                    padding: '0.65rem 0.85rem',
                  }}>
                    <div style={{
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--coral)',
                      marginBottom: '0.4rem',
                    }}>
                      {cat} ({acts.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      {acts.map((a, i) => (
                        <span key={i} style={{ fontSize: '0.77rem', color: 'var(--txt-muted)' }}>
                          {a.name || a.activity_name || a.description || `Activity ${i + 1}`}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

// ─── Cloud platform pills derived from estate data ─────────────────────────
function CloudPlatformPills({ account, estate, onHero }) {
  const platforms = useMemo(() => {
    const layers = new Set(
      (Array.isArray(estate) ? estate : [])
        .map(e => e.resource_type?.cloud_layer)
        .filter(Boolean)
    )
    if (layers.size === 0) {
      return account?.cloud_primary ? [account.cloud_primary] : []
    }
    return Array.from(layers)
  }, [estate, account])

  if (platforms.length === 0) return null

  if (onHero) {
    return (
      <>
        {platforms.map(p => (
          <span key={p} className="glass-sm" style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
            fontSize: '0.72rem', fontWeight: 600,
            padding: '0.2rem 0.65rem', borderRadius: 20,
            color: 'var(--txt-muted)',
            marginRight: '0.35rem',
          }}>☁ {p}</span>
        ))}
      </>
    )
  }

  return (
    <>
      {platforms.map(p => (
        <span key={p} style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
          fontSize: '0.72rem', fontWeight: 600,
          padding: '0.2rem 0.65rem', borderRadius: 20,
          background: 'var(--coral-dim)', color: 'var(--coral)',
          border: '1px solid rgba(224,112,85,.2)',
        }}>☁ {p}</span>
      ))}
    </>
  )
}
