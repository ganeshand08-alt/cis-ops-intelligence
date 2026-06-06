import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { getAccounts, getTickets, updateTickets } from '../api/client.js'
import useStore from '../store/useStore.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, BarElement, Tooltip, Legend
} from 'chart.js'
import { Bar } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend)

// Ticket types — must match ticket_types.name in DB exactly
const TICKET_TYPES = [
  'Incident - P1',
  'Incident - P2',
  'Incident - P3',
  'Incident - P4',
  'Service Request',
  'Change Request',
  'Problem',
  'Access / IAM',
  'Patching',
  'Monitoring Alert',
  'Security Event',
  'Backup / Recovery',
  'Network / Connectivity',
  'Capacity / Performance',
  'Onboarding / Offboarding'
]

function computeFte(ticketData) {
  let total = 0
  TICKET_TYPES.forEach((t) => {
    const vol = ticketData[t]?.volume || 0
    const eff = ticketData[t]?.effort_hrs || 0
    total += vol * eff
  })
  return total / 160
}

// Warm chart palette
const WARM_PALETTE = ['#E07055','#C8893C','#F08872','#DCA563','#A8432A','#966010','#F4A58A','#E8C088']

// Priority left-border colours for P1-P4 rows
const PRIORITY_COLORS = {
  'Incident - P1': 'var(--red)',
  'Incident - P2': 'var(--amber)',
  'Incident - P3': 'var(--blue)',
  'Incident - P4': 'var(--txt-faint)',
}

export default function TicketIntelligence() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [accounts, setAccounts]         = useState([])
  const [gridData, setGridData]         = useState({}) // { accountId: { ticketType: { volume, effort_hrs } } }
  const [dirtyData, setDirtyData]       = useState({}) // same shape, only modified cells
  const [loading, setLoading]           = useState(true)
  const [saving, setSaving]             = useState(false)
  const [error, setError]               = useState(null)
  const [ticketTypeIds, setTicketTypeIds]  = useState({})

  const isDirty = Object.keys(dirtyData).length > 0

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const accRes = await getAccounts()
      const accs = accRes.data || []
      setAccounts(accs)

      const ticketResults = await Promise.allSettled(
        accs.map((acc) => getTickets(acc.id))
      )

      const grid = {}
      const typeIdMap = {}
      accs.forEach((acc, i) => {
        const result = ticketResults[i]
        grid[acc.id] = {}
        TICKET_TYPES.forEach((t) => { grid[acc.id][t] = { volume: 0, effort_hrs: 0 } })
        if (result.status === 'fulfilled') {
          const rows = result.value.data || []
          rows.forEach((row) => {
            if (row.ticket_type_id) typeIdMap[row.name] = row.ticket_type_id
            if (TICKET_TYPES.includes(row.name)) {
              grid[acc.id][row.name] = {
                volume: row.volume_per_month || 0,
                effort_hrs: row.effort_hrs || 0
              }
            }
          })
        }
      })
      setTicketTypeIds(typeIdMap)
      setGridData(grid)
      setDirtyData({})
    } catch (err) {
      setError(err.message)
      showToast(`Failed to load ticket data: ${err.message}`, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Get effective value (dirty overrides base)
  const getCell = (accountId, ticketType, field) => {
    return dirtyData[accountId]?.[ticketType]?.[field]
      ?? gridData[accountId]?.[ticketType]?.[field]
      ?? 0
  }

  const handleCellChange = (accountId, ticketType, field, rawValue) => {
    const value = parseFloat(rawValue) || 0
    setDirtyData((prev) => ({
      ...prev,
      [accountId]: {
        ...prev[accountId],
        [ticketType]: {
          ...prev[accountId]?.[ticketType],
          [field]: value
        }
      }
    }))
  }

  const handleSave = async () => {
    if (!isDirty) return
    setSaving(true)
    try {
      const promises = Object.entries(dirtyData).map(([accountId, ticketChanges]) => {
        // Merge dirty into base for this account
        const merged = {}
        TICKET_TYPES.forEach((t) => {
          merged[t] = {
            volume: getCell(accountId, t, 'volume'),
            effort_hrs: getCell(accountId, t, 'effort_hrs')
          }
        })
        const payload = TICKET_TYPES.map((t) => ({
          ticket_type_id: ticketTypeIds[t],
          volume_per_month: merged[t].volume,
          effort_hrs: merged[t].effort_hrs
        }))
        return updateTickets(accountId, payload)
      })
      await Promise.all(promises)
      // Commit dirty into base
      setGridData((prev) => {
        const next = { ...prev }
        Object.entries(dirtyData).forEach(([accountId, changes]) => {
          next[accountId] = { ...next[accountId] }
          Object.entries(changes).forEach(([ticketType, vals]) => {
            next[accountId][ticketType] = { ...next[accountId][ticketType], ...vals }
          })
        })
        return next
      })
      setDirtyData({})
      showToast('Ticket data saved successfully', 'success')
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  // KPIs
  const kpis = useMemo(() => {
    if (!accounts.length) return { totalVol: 0, avgEffort: 0, totalFte: 0, accountsWithData: 0 }
    let totalVol = 0
    let totalEffortHrs = 0
    let totalFte = 0
    let accountsWithData = 0
    accounts.forEach((acc) => {
      let accVol = 0
      TICKET_TYPES.forEach((t) => {
        const vol = getCell(acc.id, t, 'volume')
        const eff = getCell(acc.id, t, 'effort_hrs')
        totalVol += vol
        totalEffortHrs += vol * eff
        accVol += vol
      })
      if (accVol > 0) accountsWithData++
      totalFte += computeFte(
        Object.fromEntries(TICKET_TYPES.map((t) => [t, {
          volume: getCell(acc.id, t, 'volume'),
          effort_hrs: getCell(acc.id, t, 'effort_hrs')
        }]))
      )
    })
    const avgEffort = totalVol > 0 ? totalEffortHrs / totalVol : 0
    return { totalVol, avgEffort, totalFte, accountsWithData }
  }, [accounts, gridData, dirtyData])

  if (loading) return <LoadingSpinner message="Loading ticket data…" />
  if (error) return (
    <div className="view animate-fade-in">
      <div className="error-state">
        <span className="error-icon">⚠</span>
        <p>{error}</p>
        <button className="btn btn-teal" onClick={load}>Retry</button>
      </div>
    </div>
  )

  return (
    <div className="view animate-fade-in">

      {/* Hero Section */}
      <div className="hero-glass p-6 mb-6">
        <div className="orb-amber" style={{ position: 'absolute', width: '16rem', height: '16rem', top: '-4rem', right: '-2.5rem', opacity: 0.5 }} />
        <div className="orb-coral" style={{ position: 'absolute', width: '12rem', height: '12rem', bottom: '-3.5rem', left: '1.5rem', opacity: 0.4 }} />
        <div style={{ position: 'relative', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="glass-coral" style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem' }}>🎫</div>
            <div>
              <h1 className="gradient-text" style={{ fontSize: '1.875rem', fontWeight: 700, margin: 0 }}>Ticket Intelligence</h1>
              <p style={{ color: 'rgba(245,237,232,0.62)', fontSize: '0.875rem', marginTop: '0.125rem' }}>Support volume, effort, and SLA performance</p>
            </div>
          </div>
          {editMode && isDirty && (
            <button
              onClick={handleSave}
              disabled={saving}
              style={{
                background: 'var(--coral-dim)', border: '1px solid rgba(224,112,85,0.30)',
                color: 'var(--coral-light)', borderRadius: 'var(--radius)', padding: '0.5rem 1.25rem',
                fontWeight: 600, cursor: 'pointer', fontSize: '0.875rem',
              }}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
        {[
          { label: 'Total Vol / Month',   value: kpis.totalVol.toLocaleString(),    sub: 'across all accounts', icon: '🎫', accent: '#E07055' },
          { label: 'Avg Effort / Ticket', value: `${kpis.avgEffort.toFixed(1)}h`,    sub: 'weighted average',   icon: '⏱️', accent: '#C8893C' },
          { label: 'FTE from Tickets',    value: kpis.totalFte.toFixed(2),           sub: 'practice-wide',      icon: '👥', accent: '#5b8fe0' },
          { label: 'Accounts with Data',  value: kpis.accountsWithData,              sub: `of ${accounts.length} accounts`, icon: '🏢', accent: '#52d48a' },
        ].map((k) => (
          <div key={k.label} className="glass" style={{ borderRadius: 16, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: `${k.accent}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>{k.icon}</div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#F5EDE8', lineHeight: 1, letterSpacing: '-0.02em' }}>{k.value}</div>
            <div>
              <div style={{ fontSize: '0.69rem', fontWeight: 600, color: 'rgba(245,237,232,0.62)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{k.label}</div>
              <div style={{ fontSize: '0.68rem', color: 'rgba(245,237,232,0.38)', marginTop: '0.1rem' }}>{k.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Ticket Grid */}
      <div className="glass" style={{ borderRadius: 16, overflow: 'hidden', marginBottom: '2rem' }}>
        <div style={{
          padding: '0.85rem 1.25rem', borderBottom: '1px solid rgba(255,248,244,0.08)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#F5EDE8' }}>Volume &amp; Effort Grid</span>
          <span style={{ fontSize: '0.75rem', color: 'rgba(245,237,232,0.38)' }}>vol / effort(h) per account</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr>
                <th style={{
                  background: 'rgba(255,248,244,0.06)', color: 'rgba(245,237,232,0.38)', padding: '0.65rem 0.9rem',
                  textAlign: 'left', borderBottom: '1px solid rgba(255,248,244,0.08)', borderRight: '2px solid rgba(255,248,244,0.08)',
                  position: 'sticky', left: 0, zIndex: 2, minWidth: '200px',
                  fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em'
                }}>
                  Ticket Type
                </th>
                {accounts.map((acc) => (
                  <th key={acc.id} style={{
                    background: 'rgba(255,248,244,0.06)', color: 'rgba(245,237,232,0.38)', padding: '0.65rem 0.9rem',
                    textAlign: 'center', borderBottom: '1px solid rgba(255,248,244,0.08)', borderRight: '1px solid rgba(255,248,244,0.05)',
                    minWidth: '140px', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em'
                  }}>
                    {acc.short_name || acc.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TICKET_TYPES.map((ticketType) => {
                const priorityColor = PRIORITY_COLORS[ticketType]
                return (
                  <tr key={ticketType}>
                    <td style={{
                      padding: '0.5rem 0.9rem', borderBottom: '1px solid rgba(255,248,244,0.05)',
                      borderRight: '2px solid rgba(255,248,244,0.08)', position: 'sticky', left: 0, zIndex: 1,
                      background: 'rgba(14,12,11,0.85)', fontWeight: 500, color: '#F5EDE8', fontSize: '0.82rem',
                      ...(priorityColor ? { borderLeft: `3px solid ${priorityColor}` } : {})
                    }}>
                      {ticketType}
                    </td>
                    {accounts.map((acc) => {
                      const vol = getCell(acc.id, ticketType, 'volume')
                      const eff = getCell(acc.id, ticketType, 'effort_hrs')
                      const isDirtyCell = dirtyData[acc.id]?.[ticketType] !== undefined
                      return (
                        <td key={acc.id} style={{
                          padding: '0.4rem 0.6rem', borderBottom: '1px solid rgba(255,248,244,0.05)',
                          borderRight: '1px solid rgba(255,248,244,0.04)', textAlign: 'center',
                          background: isDirtyCell ? 'rgba(224,112,85,0.06)' : 'transparent'
                        }}>
                          <div className="ticket-cell-pair">
                            {editMode ? (
                              <>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', justifyContent: 'center' }}>
                                  <input
                                    className="num-input"
                                    type="number"
                                    min="0"
                                    value={vol || ''}
                                    placeholder="0"
                                    onChange={(e) => handleCellChange(acc.id, ticketType, 'volume', e.target.value)}
                                    style={{ background: 'rgba(255,248,244,0.06)', border: '1px solid rgba(255,248,244,0.12)', borderRadius: 'var(--radius)', color: '#F5EDE8', padding: '0.3rem 0.4rem' }}
                                  />
                                  <span style={{ fontSize: '0.65rem', color: 'rgba(245,237,232,0.38)' }}>vol</span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', justifyContent: 'center' }}>
                                  <input
                                    className="num-input"
                                    type="number"
                                    min="0"
                                    step="0.5"
                                    value={eff || ''}
                                    placeholder="0"
                                    onChange={(e) => handleCellChange(acc.id, ticketType, 'effort_hrs', e.target.value)}
                                    style={{ background: 'rgba(255,248,244,0.06)', border: '1px solid rgba(255,248,244,0.12)', borderRadius: 'var(--radius)', color: '#F5EDE8', padding: '0.3rem 0.4rem' }}
                                  />
                                  <span style={{ fontSize: '0.65rem', color: 'rgba(245,237,232,0.38)' }}>h</span>
                                </div>
                              </>
                            ) : (
                              <>
                                <div style={{ fontWeight: 600, color: vol > 0 ? '#F5EDE8' : 'rgba(245,237,232,0.30)', fontSize: '0.85rem' }}>
                                  {vol > 0 ? vol.toLocaleString() : '—'}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'rgba(245,237,232,0.50)' }}>
                                  {eff > 0 ? `${eff}h` : '—'}
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                )
              })}

              {/* FTE row */}
              <tr style={{ background: 'rgba(255,248,244,0.04)' }}>
                <td style={{
                  padding: '0.55rem 0.9rem', borderTop: '2px solid rgba(255,248,244,0.12)',
                  borderRight: '2px solid rgba(255,248,244,0.08)', position: 'sticky', left: 0,
                  background: 'rgba(14,12,11,0.90)', fontWeight: 700, color: '#E07055',
                  fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.04em'
                }}>
                  FTE Equivalent
                </td>
                {accounts.map((acc) => {
                  const fte = computeFte(
                    Object.fromEntries(TICKET_TYPES.map((t) => [t, {
                      volume: getCell(acc.id, t, 'volume'),
                      effort_hrs: getCell(acc.id, t, 'effort_hrs')
                    }]))
                  )
                  return (
                    <td key={acc.id} style={{
                      padding: '0.55rem 0.6rem', borderTop: '2px solid rgba(255,248,244,0.12)',
                      borderRight: '1px solid rgba(255,248,244,0.04)', textAlign: 'center',
                      fontWeight: 700, color: '#E07055', fontSize: '0.88rem'
                    }}>
                      {fte.toFixed(2)}
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-account summary cards */}
      <div style={{ marginBottom: '1rem' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'rgba(245,237,232,0.38)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '1rem' }}>
          Account Breakdown
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
          {accounts.map((acc) => {
            const typedData = Object.fromEntries(
              TICKET_TYPES.map((t) => [t, {
                volume: getCell(acc.id, t, 'volume'),
                effort_hrs: getCell(acc.id, t, 'effort_hrs')
              }])
            )
            const totalVol = TICKET_TYPES.reduce((s, t) => s + typedData[t].volume, 0)
            const totalEffortHrs = TICKET_TYPES.reduce((s, t) => s + typedData[t].volume * typedData[t].effort_hrs, 0)
            const fte = computeFte(typedData)

            // Top 5 by volume for bar chart
            const sorted = [...TICKET_TYPES]
              .map((t) => ({ label: t, vol: typedData[t].volume }))
              .filter((x) => x.vol > 0)
              .sort((a, b) => b.vol - a.vol)
              .slice(0, 5)

            const chartData = {
              labels: sorted.map((x) => x.label.length > 20 ? x.label.slice(0, 20) + '…' : x.label),
              datasets: [{
                label: 'Vol/mo',
                data: sorted.map((x) => x.vol),
                backgroundColor: sorted.map((_, i) => WARM_PALETTE[i % WARM_PALETTE.length]),
                borderWidth: 0,
                borderRadius: 4
              }]
            }
            const chartOpts = {
              responsive: true,
              maintainAspectRatio: false,
              indexAxis: 'y',
              plugins: {
                legend: { display: false },
                tooltip: {
                  backgroundColor: 'rgba(14,12,11,0.90)',
                  borderColor: 'rgba(255,248,244,0.12)',
                  borderWidth: 1,
                  titleColor: '#F5EDE8',
                  bodyColor: 'rgba(245,237,232,0.70)',
                  callbacks: { label: (ctx) => ` ${ctx.raw} tickets/mo` }
                }
              },
              scales: {
                x: { ticks: { color: 'rgba(245,237,232,0.55)', font: { family: 'Inter', size: 11 } }, grid: { color: 'rgba(255,248,244,0.06)' } },
                y: { ticks: { color: 'rgba(245,237,232,0.55)', font: { family: 'Inter', size: 11 } }, grid: { color: 'rgba(255,248,244,0.06)' } }
              }
            }

            return (
              <div key={acc.id} className="glass" style={{ borderRadius: 16, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <span style={{
                      width: 32, height: 32, borderRadius: 8,
                      background: 'rgba(224,112,85,0.12)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.75rem', fontWeight: 700, color: '#E07055',
                    }}>
                      {acc.name?.[0]?.toUpperCase() || '?'}
                    </span>
                    <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#F5EDE8' }}>{acc.name}</span>
                  </div>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#E07055' }}>
                    {fte.toFixed(2)} FTE
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.78rem', color: 'rgba(245,237,232,0.62)' }}>
                  <span>Total vol: <strong style={{ color: '#F5EDE8' }}>{totalVol.toLocaleString()}</strong>/mo</span>
                  <span>Total effort: <strong style={{ color: '#DCA563' }}>{totalEffortHrs.toFixed(0)}</strong>h/mo</span>
                </div>
                {sorted.length > 0 && (
                  <div style={{ height: '120px' }}>
                    <Bar data={chartData} options={chartOpts} />
                  </div>
                )}
                {sorted.length === 0 && (
                  <div style={{ height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(245,237,232,0.30)', fontSize: '0.78rem' }}>
                    No ticket data entered yet
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
