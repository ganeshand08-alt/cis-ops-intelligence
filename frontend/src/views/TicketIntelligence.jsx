import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { getAccounts, getTickets, updateTickets } from '../api/client.js'
import useStore from '../store/useStore.js'
import KpiCard from '../components/KpiCard.jsx'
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
      <div className="view-header">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1>Ticket Intelligence</h1>
            <p>Track ticket volumes and effort across accounts</p>
          </div>
          {editMode && isDirty && (
            <button className="btn btn-teal" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid" style={{ marginBottom: '1.5rem' }}>
        <KpiCard label="Total Vol / Month" value={kpis.totalVol.toLocaleString()} subValue="across all accounts" accentColor="var(--teal)" icon="🎫" iconBg="var(--teal-dim)" />
        <KpiCard label="Avg Effort / Ticket" value={`${kpis.avgEffort.toFixed(1)}h`} subValue="weighted average" accentColor="var(--amber)" icon="⏱️" iconBg="rgba(240,165,0,0.1)" />
        <KpiCard label="FTE from Tickets" value={kpis.totalFte.toFixed(2)} subValue="practice-wide" accentColor="var(--purple)" icon="👥" iconBg="var(--purple-dim)" />
        <KpiCard label="Accounts with Data" value={kpis.accountsWithData} subValue={`of ${accounts.length} accounts`} accentColor="var(--green)" icon="🏢" iconBg="var(--green-dim)" />
      </div>

      {/* Ticket Grid */}
      <div className="ticket-grid" style={{ marginBottom: '2rem' }}>
        <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr>
                <th style={{
                  background: 'var(--surface2)', color: 'var(--txt-muted)', padding: '0.65rem 0.9rem',
                  textAlign: 'left', borderBottom: '1px solid var(--border)', borderRight: '2px solid var(--border)',
                  position: 'sticky', left: 0, zIndex: 2, minWidth: '200px',
                  fontFamily: 'var(--font-display)', fontSize: '0.72rem', fontWeight: 600,
                  textTransform: 'uppercase', letterSpacing: '0.05em'
                }}>
                  Ticket Type
                </th>
                {accounts.map((acc) => (
                  <th key={acc.id} style={{
                    background: 'var(--surface2)', color: 'var(--txt-muted)', padding: '0.65rem 0.9rem',
                    textAlign: 'center', borderBottom: '1px solid var(--border)', borderRight: '1px solid var(--border)',
                    minWidth: '140px', fontFamily: 'var(--font-display)', fontSize: '0.72rem',
                    fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em'
                  }}>
                    {acc.short_name || acc.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TICKET_TYPES.map((ticketType, rowIdx) => (
                <tr key={ticketType}>
                  <td style={{
                    padding: '0.5rem 0.9rem', borderBottom: '1px solid var(--border-soft)',
                    borderRight: '2px solid var(--border)', position: 'sticky', left: 0, zIndex: 1,
                    background: 'var(--surface)', fontWeight: 500, color: 'var(--txt)'
                  }}>
                    {ticketType}
                  </td>
                  {accounts.map((acc) => {
                    const vol = getCell(acc.id, ticketType, 'volume')
                    const eff = getCell(acc.id, ticketType, 'effort_hrs')
                    const isDirtyCell = dirtyData[acc.id]?.[ticketType] !== undefined
                    return (
                      <td key={acc.id} style={{
                        padding: '0.4rem 0.6rem', borderBottom: '1px solid var(--border-soft)',
                        borderRight: '1px solid var(--border-soft)', textAlign: 'center',
                        background: isDirtyCell ? 'rgba(19,168,158,0.04)' : 'transparent'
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
                                />
                                <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)' }}>vol</span>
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
                                />
                                <span style={{ fontSize: '0.65rem', color: 'var(--txt-faint)' }}>h</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: vol > 0 ? 'var(--txt)' : 'var(--txt-faint)', fontSize: '0.85rem' }}>
                                {vol > 0 ? vol.toLocaleString() : '—'}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>
                                {eff > 0 ? `${eff}h` : '—'}
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}

              {/* FTE row */}
              <tr style={{ background: 'var(--surface2)' }}>
                <td style={{
                  padding: '0.55rem 0.9rem', borderTop: '2px solid var(--border)',
                  borderRight: '2px solid var(--border)', position: 'sticky', left: 0,
                  background: 'var(--surface2)', fontWeight: 700, color: 'var(--teal)',
                  fontFamily: 'var(--font-display)', fontSize: '0.78rem', textTransform: 'uppercase'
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
                      padding: '0.55rem 0.6rem', borderTop: '2px solid var(--border)',
                      borderRight: '1px solid var(--border-soft)', textAlign: 'center',
                      fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--teal)', fontSize: '0.88rem'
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
        <div className="section-title" style={{ marginBottom: '1rem' }}>Account Breakdown</div>
        <div className="grid-2">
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
                backgroundColor: 'rgba(19,168,158,0.5)',
                borderColor: 'var(--teal)',
                borderWidth: 1,
                borderRadius: 4
              }]
            }
            const chartOpts = {
              responsive: true,
              maintainAspectRatio: false,
              indexAxis: 'y',
              plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ` ${ctx.raw} tickets/mo` } } },
              scales: {
                x: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { color: '#8b949e', font: { size: 10 } } },
                y: { grid: { display: false }, ticks: { color: '#8b949e', font: { size: 10 } } }
              }
            }

            return (
              <div key={acc.id} className="card-sm" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h4 style={{ fontFamily: 'var(--font-display)' }}>{acc.name}</h4>
                  <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--teal)', fontFamily: 'var(--font-display)' }}>
                    {fte.toFixed(2)} FTE
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
                  <span>Total vol: <strong style={{ color: 'var(--txt)' }}>{totalVol.toLocaleString()}</strong>/mo</span>
                  <span>Total effort: <strong style={{ color: 'var(--txt)' }}>{totalEffortHrs.toFixed(0)}</strong>h/mo</span>
                </div>
                {sorted.length > 0 && (
                  <div style={{ height: '120px' }}>
                    <Bar data={chartData} options={chartOpts} />
                  </div>
                )}
                {sorted.length === 0 && (
                  <div style={{ height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--txt-faint)', fontSize: '0.78rem' }}>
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
