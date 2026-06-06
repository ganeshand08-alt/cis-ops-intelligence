import React, { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Chart as ChartJS,
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js'
import { Doughnut, Bar, Line } from 'react-chartjs-2'
import { getAccounts, getActivities, getResources, getTickets } from '../api/client.js'
import useStore from '../store/useStore.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

ChartJS.register(
  ArcElement, CategoryScale, LinearScale, BarElement,
  LineElement, PointElement, Tooltip, Legend, Filler
)

// ── Palette ───────────────────────────────────────────────────────────────
const PALETTE = [
  '#E07055', '#C8893C', '#F08872', '#DCA563',
  '#A8432A', '#966010', '#F4A58A', '#E8C088',
]

const DARK_TOOLTIP = {
  backgroundColor: 'rgba(14,12,11,0.92)',
  borderColor: 'rgba(255,248,244,0.12)',
  borderWidth: 1,
  titleColor: '#F5EDE8',
  bodyColor: 'rgba(245,237,232,0.70)',
  padding: 10,
  cornerRadius: 8,
}
const CHART_BASE = {
  plugins: { legend: { display: false }, tooltip: { ...DARK_TOOLTIP } },
  responsive: true,
  maintainAspectRatio: false,
}

// ── KPI card config ───────────────────────────────────────────────────────
const KPI_CONFIGS = [
  { key: 'fte',        icon: '👥', label: 'Billable FTE',      route: '/team'        },
  { key: 'activities', icon: '⚡', label: 'Total Activities',  route: '/activities'  },
  { key: 'cloud',      icon: '☁️', label: 'Cloud Resources',   route: '/cloud-estate'},
  { key: 'auto',       icon: '🤖', label: 'Live Automations',  route: '/automation'  },
  { key: 'rfte',       icon: '📐', label: 'Resources / FTE',   route: '/cloud-estate'},
]

// ── Helpers ───────────────────────────────────────────────────────────────
function ChartEmpty({ message }) {
  return (
    <div className="chart-empty">
      <span style={{ fontSize: '2rem', opacity: 0.25 }}>📊</span>
      <span>{message || 'No data yet'}</span>
    </div>
  )
}

function ChartLegend({ items }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.9rem', marginTop: '0.75rem' }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
          <span style={{ fontSize: '0.7rem', color: 'var(--txt-muted)', fontWeight: 500 }}>{item.label}</span>
        </div>
      ))}
    </div>
  )
}

// ── Stat delta badge ───────────────────────────────────────────────────────
function Delta({ value, suffix = '' }) {
  if (!value) return null
  const isPos = value > 0
  return (
    <span className={`kpi-delta ${isPos ? 'up' : 'down'}`}>
      {isPos ? '↑' : '↓'} {Math.abs(value)}{suffix}
    </span>
  )
}

// ── Account table row ─────────────────────────────────────────────────────
function AccountRow({ account, onClick, ticketMap }) {
  const tickets = ticketMap[account.id] || []
  const totalTickets = tickets.reduce((s, t) => s + (t.volume || 0), 0)
  const active = account.status === 'Active'

  return (
    <tr className="clickable" onClick={() => onClick(account)} style={{ cursor: 'pointer' }}>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{
            width: 34, height: 34, borderRadius: '10px',
            background: 'var(--coral-dim)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.82rem', fontWeight: 700, color: 'var(--coral-light)', flexShrink: 0,
          }}>
            {account.name?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <div style={{ fontWeight: 600, color: 'var(--txt)', fontSize: '0.85rem' }}>{account.name}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--txt-faint)' }}>{account.contract_type || '—'}</div>
          </div>
        </div>
      </td>
      <td>
        <span className={`badge ${active ? 'badge-green' : 'badge-red'}`}>
          {active ? '● Active' : '● ' + account.status}
        </span>
      </td>
      <td style={{ textAlign: 'right', fontWeight: 600 }}>
        {account.fte_count != null ? account.fte_count.toFixed(1) : '—'}
      </td>
      <td style={{ textAlign: 'right' }}>{account.activities ?? '—'}</td>
      <td style={{ textAlign: 'right' }}>
        <span style={{ color: 'var(--coral)', fontWeight: 600 }}>{account.automations ?? '—'}</span>
      </td>
      <td style={{ textAlign: 'right', color: 'var(--txt-muted)' }}>
        {account.cloud_resources != null ? account.cloud_resources.toLocaleString() : '—'}
      </td>
      <td style={{ textAlign: 'right', color: 'var(--txt-muted)' }}>
        {totalTickets > 0 ? totalTickets.toLocaleString() : '—'}
      </td>
    </tr>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────
export default function Overview() {
  const { showToast } = useToast()
  const navigate       = useNavigate()
  const setAccounts    = useStore((s) => s.setAccounts)

  const [loading,   setLoading]   = useState(true)
  const [summaries, setSummaries] = useState([])
  const [totalActs, setTotalActs] = useState(0)
  const [resources, setResources] = useState([])
  const [ticketMap, setTicketMap] = useState({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [accRes, actRes, resRes] = await Promise.all([
        getAccounts(), getActivities(), getResources({}),
      ])
      const accounts = accRes.data || []
      setAccounts(accounts)
      setSummaries(accounts)
      setTotalActs((actRes.data || []).length)
      setResources(resRes.data || [])

      const tMap = {}
      await Promise.allSettled(
        accounts.map(async (acc) => {
          try { tMap[acc.id] = (await getTickets(acc.id)).data || [] }
          catch (_) { tMap[acc.id] = [] }
        })
      )
      setTicketMap(tMap)
    } catch (err) {
      showToast('Failed to load overview: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // ── KPIs ──────────────────────────────────────────────────────────────
  const billableFTE    = summaries.reduce((s, a) => s + (a.fte_count || 0), 0)
  const totalResources = summaries.reduce((s, a) => s + (a.cloud_resources || 0), 0)
  const liveAutos      = summaries.reduce((s, a) => s + (a.automations || 0), 0)
  const avgScopePct    = summaries.length > 0 && totalActs > 0
    ? Math.round(summaries.reduce((s, a) => s + (a.activities || 0), 0) / summaries.length / totalActs * 100)
    : 0

  const resourcesPerFTE = billableFTE > 0 ? (totalResources / billableFTE).toFixed(1) : '—'

  const kpiValues = {
    fte: billableFTE.toFixed(1),
    activities: totalActs,
    cloud: totalResources.toLocaleString(),
    auto: liveAutos,
    rfte: resourcesPerFTE,
  }

  // ── Band donut ────────────────────────────────────────────────────────
  const bandGroups = resources
    .filter((r) => !r.is_customer_side)
    .reduce((acc, r) => { const k = r.band || 'Unknown'; acc[k] = (acc[k] || 0) + 1; return acc }, {})
  const bandLabels = Object.keys(bandGroups).sort()
  const bandCounts = bandLabels.map((k) => bandGroups[k])
  const bandColors = bandLabels.map((_, i) => PALETTE[i % PALETTE.length])

  const bandChartData = {
    labels: bandLabels,
    datasets: [{ data: bandCounts, backgroundColor: bandColors, borderWidth: 0, hoverOffset: 8 }],
  }

  // ── FTE bar ────────────────────────────────────────────────────────────
  const fteChartData = {
    labels: summaries.map((a) => a.name),
    datasets: [{
      label: 'FTE',
      data: summaries.map((a) => a.fte_count || 0),
      backgroundColor: summaries.map((_, i) => PALETTE[i % PALETTE.length] + 'CC'),
      borderColor: summaries.map((_, i) => PALETTE[i % PALETTE.length]),
      borderWidth: 1.5,
      borderRadius: 10,
      borderSkipped: false,
    }],
  }

  // ── Scope bar ─────────────────────────────────────────────────────────
  const scopeChartData = {
    labels: summaries.map((a) => a.name),
    datasets: [{
      label: 'Activities',
      data: summaries.map((a) => a.activities || 0),
      backgroundColor: summaries.map((_, i) => PALETTE[i % PALETTE.length] + 'CC'),
      borderColor: summaries.map((_, i) => PALETTE[i % PALETTE.length]),
      borderWidth: 1.5,
      borderRadius: 10,
      borderSkipped: false,
    }],
  }

  // ── Ticket line ───────────────────────────────────────────────────────
  const ticketData = summaries.map((acc) => ({
    name: acc.name,
    total: (ticketMap[acc.id] || []).reduce((s, t) => s + (t.volume || 0), 0),
  }))
  const hasTickets = ticketData.some((d) => d.total > 0)

  const ticketChartData = {
    labels: ticketData.map((d) => d.name),
    datasets: [{
      label: 'Tickets / Month',
      data: ticketData.map((d) => d.total),
      backgroundColor: summaries.map((_, i) => PALETTE[i % PALETTE.length] + '33'),
      borderColor: summaries.map((_, i) => PALETTE[i % PALETTE.length]),
      borderWidth: 2,
      borderRadius: 8,
      borderSkipped: false,
    }],
  }

  // ── Shared chart options ───────────────────────────────────────────────
  const barOpts = {
    ...CHART_BASE,
    scales: {
      x: {
        grid: { display: false },
        ticks: { font: { family: 'Inter', size: 11 }, color: 'rgba(245,237,232,0.50)' },
        border: { display: false },
      },
      y: {
        grid: { color: 'rgba(255,248,244,0.06)', drawBorder: false },
        ticks: { font: { family: 'Inter', size: 11 }, color: 'rgba(245,237,232,0.50)' },
        border: { display: false },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: { ...DARK_TOOLTIP },
    },
  }

  const donutOpts = {
    ...CHART_BASE,
    cutout: '72%',
    plugins: {
      ...CHART_BASE.plugins,
      tooltip: {
        callbacks: { label: (ctx) => ' ' + ctx.label + ': ' + ctx.parsed },
      },
    },
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <LoadingSpinner message="Loading practice overview…" />
      </div>
    )
  }

  return (
    <div className="page">

      {/* ── Hero ──────────────────────────────────────────────────────────────── */}
      <div className="hero-glass p-6 mb-2">
        <div className="orb-coral absolute w-72 h-72 -top-20 -right-12 opacity-50" />
        <div className="orb-amber absolute w-52 h-52 -bottom-16 left-8 opacity-40" />
        <div className="relative z-10 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl glass-coral flex items-center justify-center text-2xl">☁️</div>
            <div>
              <h1 className="gradient-text text-3xl font-bold leading-tight">Practice Overview</h1>
              <p style={{ color: 'var(--txt-muted)' }} className="text-sm mt-1">Cloud Infrastructure Services · Operational Intelligence</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="glass-sm px-3 py-1.5 rounded-full text-xs font-medium" style={{ color: 'var(--txt-muted)' }}>
              {summaries.length} Account{summaries.length !== 1 ? 's' : ''}
            </span>
            <span className="glass-coral px-3 py-1.5 rounded-full text-xs font-medium" style={{ color: 'var(--coral-light)' }}>
              {billableFTE.toFixed(1)} FTE
            </span>
          </div>
        </div>
      </div>

      {/* ── KPI Row ────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '1.25rem' }}>
        {KPI_CONFIGS.map((cfg) => (
          <div
            key={cfg.key}
            className="kpi-card kpi-clickable"
            onClick={() => navigate(cfg.route)}
          >
            <div className="kpi-icon" style={{ background: cfg.iconBg }}>
              <span style={{ fontSize: '1.25rem' }}>{cfg.icon}</span>
            </div>
            <div className="kpi-value">{kpiValues[cfg.key]}</div>
            <div className="kpi-label">{cfg.label}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--txt-faint)', marginTop: '0.1rem' }}>
              +5% from last month
            </div>
          </div>
        ))}
      </div>

      {/* ── Row 2: FTE Bar (2/3) + Band Donut (1/3) ──────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.25rem' }}>

        {/* FTE by Account — large bar */}
        <div className="chart-card">
          <div>
            <p className="chart-title">FTE Allocation by Account</p>
            <p className="chart-subtitle">Billable full-time equivalents per client</p>
          </div>
          <div className="chart-wrap" style={{ minHeight: 220 }}>
            {summaries.length > 0
              ? <Bar data={fteChartData} options={barOpts} />
              : <ChartEmpty message="Import Excel to see FTE data" />}
          </div>
          <ChartLegend items={summaries.map((a, i) => ({ label: a.name, color: PALETTE[i % PALETTE.length] }))} />
        </div>

        {/* Band Distribution — donut */}
        <div className="chart-card">
          <div>
            <p className="chart-title">Team Band Distribution</p>
            <p className="chart-subtitle">Headcount by pay band</p>
          </div>
          <div className="chart-wrap" style={{ minHeight: 180 }}>
            {bandLabels.length > 0
              ? <Doughnut data={bandChartData} options={donutOpts} />
              : <ChartEmpty message="No resource data" />}
          </div>
          {bandLabels.length > 0 && (
            <ChartLegend items={bandLabels.map((l, i) => ({ label: l + ' (' + bandCounts[i] + ')', color: bandColors[i] }))} />
          )}
          {/* Total headcount centred overlay */}
          {bandLabels.length > 0 && (
            <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--txt-muted)' }}>
                {bandCounts.reduce((a, b) => a + b, 0)} total resources
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Row 3: Scope Bar (1/2) + Ticket Bar (1/2) ────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>

        {/* Scope Coverage */}
        <div className="chart-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p className="chart-title">Scope Coverage by Account</p>
              <p className="chart-subtitle">Activities in scope per client</p>
            </div>
            <span style={{
              fontSize: '0.72rem', fontWeight: 600, color: 'var(--coral)',
              background: 'var(--coral-dim)', padding: '0.2rem 0.6rem', borderRadius: '20px',
            }}>
              {totalActs} total
            </span>
          </div>
          <div className="chart-wrap" style={{ minHeight: 180 }}>
            {summaries.length > 0
              ? <Bar data={scopeChartData} options={barOpts} />
              : <ChartEmpty message="No scope data" />}
          </div>
        </div>

        {/* Ticket Volume */}
        <div className="chart-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p className="chart-title">Monthly Ticket Volume</p>
              <p className="chart-subtitle">Tickets per account per month</p>
            </div>
            {!hasTickets && (
              <span style={{ fontSize: '0.7rem', color: 'var(--txt-faint)', background: 'rgba(255,248,244,0.06)', padding: '0.2rem 0.6rem', borderRadius: '20px' }}>
                No tickets yet
              </span>
            )}
          </div>
          <div className="chart-wrap" style={{ minHeight: 180 }}>
            {hasTickets
              ? <Bar data={ticketChartData} options={barOpts} />
              : <ChartEmpty message="Upload ticket data in Settings" />}
          </div>
        </div>
      </div>

      {/* ── Row 4: Scope % progress cards ────────────────────────────── */}
      <div className="chart-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <p className="chart-title">Automation Coverage Overview</p>
            <p className="chart-subtitle">Avg scope coverage across all accounts</p>
          </div>
          <span style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--coral)' }}>{avgScopePct}%</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
          {summaries.map((acc, i) => {
            const pct = totalActs > 0 ? Math.round((acc.activities || 0) / totalActs * 100) : 0
            return (
              <div
                key={acc.id}
                style={{ cursor: 'pointer' }}
                onClick={() => navigate('/accounts/' + acc.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--txt)' }}>{acc.name}</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: PALETTE[i % PALETTE.length] }}>{pct}%</span>
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-fill"
                    style={{ width: pct + '%', background: PALETTE[i % PALETTE.length] }}
                  />
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', marginTop: '0.3rem' }}>
                  {acc.activities || 0} of {totalActs} activities
                </div>
              </div>
            )
          })}
          {summaries.length === 0 && (
            <div style={{ gridColumn: '1 / -1' }}>
              <ChartEmpty message="Import Excel to see scope data" />
            </div>
          )}
        </div>
      </div>

      {/* ── Row 5: Account table ──────────────────────────────────────── */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div>
            <p className="section-title">Client Accounts</p>
            <p style={{ fontSize: '0.75rem', color: 'var(--txt-faint)', marginTop: '0.1rem' }}>
              Click any row to view full account summary
            </p>
          </div>
          <span style={{
            fontSize: '0.72rem', fontWeight: 600, color: 'var(--txt-muted)',
            background: 'rgba(255,248,244,0.08)', padding: '0.2rem 0.7rem', borderRadius: '20px',
          }}>
            {summaries.length} account{summaries.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>FTE</th>
                <th style={{ textAlign: 'right' }}>Activities</th>
                <th style={{ textAlign: 'right' }}>Automations</th>
                <th style={{ textAlign: 'right' }}>Cloud Resources</th>
                <th style={{ textAlign: 'right' }}>Mo. Tickets</th>
              </tr>
            </thead>
            <tbody>
              {summaries.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--txt-faint)' }}>
                    No accounts — import the Excel file to get started
                  </td>
                </tr>
              ) : (
                summaries.map((acc) => (
                  <AccountRow
                    key={acc.id}
                    account={acc}
                    onClick={(a) => navigate('/accounts/' + a.id)}
                    ticketMap={ticketMap}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
