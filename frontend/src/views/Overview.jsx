import React, { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Chart as ChartJS,
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { Doughnut, Bar } from 'react-chartjs-2'
import { getAccounts, getActivities, getResources, getTickets } from '../api/client.js'
import useStore from '../store/useStore.js'
import KpiCard from '../components/KpiCard.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend)

// ─── Colour palette ────────────────────────────────────────────────────────
const PALETTE = [
  '#14b8a6', '#6366f1', '#f59e0b', '#4ade80',
  '#38bdf8', '#f87171', '#a78bfa', '#fb923c',
]

const CHART_DEFAULTS = {
  plugins: { legend: { display: false }, tooltip: { enabled: true } },
  responsive: true,
  maintainAspectRatio: false,
}

// ─── Tiny legend ───────────────────────────────────────────────────────────
function ChartLegend({ items }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', marginTop: '0.75rem' }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <span style={{
            width: 10, height: 10, borderRadius: '50%',
            background: item.color, flexShrink: 0,
          }} />
          <span style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>{item.label}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Empty chart placeholder ───────────────────────────────────────────────
function ChartEmpty({ message }) {
  return (
    <div className="chart-empty">
      <span style={{ fontSize: '1.6rem', opacity: 0.35 }}>📊</span>
      <span style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', textAlign: 'center' }}>
        {message || 'No data yet'}
      </span>
    </div>
  )
}

// ─── Chart card wrapper ────────────────────────────────────────────────────
function ChartCard({ title, subtitle, children, style }) {
  return (
    <div className="chart-card" style={style}>
      <div style={{ marginBottom: '0.85rem' }}>
        <p className="chart-title">{title}</p>
        {subtitle && <p className="chart-subtitle">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

// ─── Account table ─────────────────────────────────────────────────────────
function AccountRow({ account, onClick }) {
  const badge = account.status === 'Active'
    ? { bg: 'rgba(74,222,128,.12)', color: 'var(--green)', label: 'Active' }
    : { bg: 'rgba(248,113,113,.12)', color: 'var(--red)', label: account.status }

  return (
    <tr
      className="clickable"
      onClick={() => onClick(account)}
      style={{ cursor: 'pointer' }}
    >
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span style={{
            width: 32, height: 32, borderRadius: 8,
            background: 'var(--surface3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.8rem', fontWeight: 700, color: 'var(--teal)',
            flexShrink: 0,
          }}>
            {account.name?.[0]?.toUpperCase() || '?'}
          </span>
          <span style={{ fontWeight: 600, color: 'var(--txt)' }}>{account.name}</span>
        </div>
      </td>
      <td>
        <span style={{
          display: 'inline-block',
          padding: '0.15rem 0.55rem',
          borderRadius: 20,
          fontSize: '0.7rem',
          fontWeight: 600,
          background: badge.bg,
          color: badge.color,
        }}>
          {badge.label}
        </span>
      </td>
      <td style={{ textAlign: 'right' }}>{account.fte_count != null ? account.fte_count.toFixed(1) : '—'}</td>
      <td style={{ textAlign: 'right' }}>{account.activities ?? '—'}</td>
      <td style={{ textAlign: 'right' }}>{account.automations ?? '—'}</td>
      <td style={{ textAlign: 'right', color: 'var(--txt-muted)' }}>
        {account.cloud_resources != null ? account.cloud_resources.toLocaleString() : '—'}
      </td>
      <td style={{ textAlign: 'right', color: 'var(--txt-muted)', fontSize: '0.8rem' }}>
        {account.contract_type || '—'}
      </td>
    </tr>
  )
}

// ─── Main component ────────────────────────────────────────────────────────
export default function Overview() {
  const { showToast } = useToast()
  const navigate       = useNavigate()
  const setAccounts    = useStore((s) => s.setAccounts)

  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState(null)
  const [summaries,  setSummaries]  = useState([])
  const [totalActs,  setTotalActs]  = useState(0)
  const [resources,  setResources]  = useState([])
  const [ticketMap,  setTicketMap]  = useState({}) // accountId → [{ticket_type, volume, effort_hrs}]

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [accRes, actRes, resRes] = await Promise.all([
        getAccounts(),
        getActivities(),
        getResources({}),
      ])
      const accounts = accRes.data || []
      setAccounts(accounts)
      setSummaries(accounts)
      setTotalActs((actRes.data || []).length)
      setResources(resRes.data || [])

      // Load tickets per account (best-effort — don't fail if one 404s)
      const tMap = {}
      await Promise.allSettled(
        accounts.map(async (acc) => {
          try {
            const r = await getTickets(acc.id)
            tMap[acc.id] = r.data || []
          } catch (_) {
            tMap[acc.id] = []
          }
        })
      )
      setTicketMap(tMap)
    } catch (err) {
      setError(err.message)
      showToast('Failed to load overview: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // ── Derived KPIs ──────────────────────────────────────────────────────────
  const totalFTE        = summaries.reduce((s, a) => s + (a.fte_count       || 0), 0)
  const totalResources  = summaries.reduce((s, a) => s + (a.cloud_resources || 0), 0)
  const liveAutomations = summaries.reduce((s, a) => s + (a.automations     || 0), 0)
  const avgScopePct     = summaries.length > 0 && totalActs > 0
    ? Math.round(summaries.reduce((s, a) => s + (a.activities || 0), 0) / summaries.length / totalActs * 100)
    : 0

  // ── Chart: Band distribution (donut) ─────────────────────────────────────
  const bandGroups = resources
    .filter(r => !r.is_customer_side)
    .reduce((acc, r) => {
      const key = r.band || 'Unknown'
      acc[key] = (acc[key] || 0) + 1
      return acc
    }, {})
  const bandLabels = Object.keys(bandGroups).sort()
  const bandCounts = bandLabels.map(k => bandGroups[k])
  const bandColors = bandLabels.map((_, i) => PALETTE[i % PALETTE.length])

  const bandChartData = {
    labels: bandLabels,
    datasets: [{ data: bandCounts, backgroundColor: bandColors, borderWidth: 0, hoverOffset: 6 }],
  }

  // ── Chart: Ticket volume by account (bar) ─────────────────────────────────
  const hasTickets = Object.values(ticketMap).some(arr => arr.length > 0)
  const ticketBarLabels = summaries.map(a => a.name)
  const ticketBarValues = summaries.map(a =>
    (ticketMap[a.id] || []).reduce((s, t) => s + (t.volume || 0), 0)
  )

  const ticketChartData = {
    labels: ticketBarLabels,
    datasets: [{
      label: 'Ticket Volume',
      data: ticketBarValues,
      backgroundColor: 'rgba(20,184,166,0.75)',
      borderRadius: 4,
      borderSkipped: false,
    }],
  }

  // ── Chart: FTE by account (bar) ──────────────────────────────────────────
  const fteChartData = {
    labels: summaries.map(a => a.name),
    datasets: [{
      label: 'FTE',
      data: summaries.map(a => parseFloat((a.fte_count || 0).toFixed(1))),
      backgroundColor: summaries.map((_, i) => PALETTE[i % PALETTE.length]),
      borderRadius: 4,
      borderSkipped: false,
    }],
  }

  // ── Chart: Scope coverage (bar) ──────────────────────────────────────────
  const scopeChartData = {
    labels: summaries.map(a => a.name),
    datasets: [{
      label: 'Activities in Scope',
      data: summaries.map(a => a.activities || 0),
      backgroundColor: 'rgba(99,102,241,0.75)',
      borderRadius: 4,
      borderSkipped: false,
    }],
  }

  const barOpts = (xLabel, yLabel) => ({
    ...CHART_DEFAULTS,
    plugins: {
      ...CHART_DEFAULTS.plugins,
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) => items[0]?.label || '',
          label: (item) => `${item.dataset.label}: ${item.raw}`,
        },
      },
    },
    scales: {
      x: {
        ticks: { color: 'var(--txt-muted)', font: { size: 11 } },
        grid: { color: 'rgba(255,255,255,0.04)' },
      },
      y: {
        ticks: { color: 'var(--txt-muted)', font: { size: 11 } },
        grid: { color: 'rgba(255,255,255,0.06)' },
        beginAtZero: true,
      },
    },
  })

  const doughnutOpts = {
    ...CHART_DEFAULTS,
    plugins: {
      ...CHART_DEFAULTS.plugins,
      tooltip: {
        callbacks: {
          label: (item) => ` ${item.label}: ${item.raw} resource${item.raw !== 1 ? 's' : ''}`,
        },
      },
    },
    cutout: '68%',
  }

  if (loading) return <LoadingSpinner message="Loading practice data…" />
  if (error) return (
    <div className="view animate-fade-in">
      <div className="error-state">
        <span className="error-icon">!</span>
        <p>{error}</p>
        <button className="btn btn-teal" onClick={load}>Retry</button>
      </div>
    </div>
  )

  return (
    <div className="view animate-fade-in">
      <div className="view-header">
        <h1>Practice Overview</h1>
        <p>High-level summary across all CIS accounts</p>
      </div>

      {/* ── KPI strip ─────────────────────────────────────────────────── */}
      <div className="kpi-grid" style={{ marginBottom: '1.5rem' }}>
        <KpiCard
          label="Total FTE"
          value={totalFTE.toFixed(1)}
          subValue={`across ${summaries.length} account${summaries.length !== 1 ? 's' : ''}`}
          accentColor="var(--teal)"
          className="kpi-clickable"
          onClick={() => navigate('/team')}
        />
        <KpiCard
          label="Activities"
          value={totalActs}
          subValue={`${avgScopePct}% avg scope coverage`}
          accentColor="var(--amber)"
          className="kpi-clickable"
          onClick={() => navigate('/activities')}
        />
        <KpiCard
          label="Cloud Resources"
          value={totalResources.toLocaleString()}
          subValue="managed assets"
          accentColor="var(--purple)"
          className="kpi-clickable"
          onClick={() => navigate('/cloud-estate')}
        />
        <KpiCard
          label="Automations Live"
          value={liveAutomations}
          subValue="deployed automations"
          accentColor="var(--green)"
          className="kpi-clickable"
          onClick={() => navigate('/automation')}
        />
      </div>

      {/* ── Charts ────────────────────────────────────────────────────── */}
      <div className="chart-grid" style={{ marginBottom: '1.5rem' }}>

        {/* Band distribution */}
        <ChartCard
          title="Resource Band Distribution"
          subtitle={`${resources.filter(r => !r.is_customer_side).length} billable resources`}
        >
          {bandLabels.length === 0 ? (
            <ChartEmpty message="No resource data — import Operations Overview Excel to populate" />
          ) : (
            <>
              <div className="chart-wrap" style={{ maxWidth: 220, margin: '0 auto' }}>
                <Doughnut data={bandChartData} options={doughnutOpts} />
              </div>
              <ChartLegend items={bandLabels.map((l, i) => ({
                label: `${l} (${bandCounts[i]})`,
                color: bandColors[i],
              }))} />
            </>
          )}
        </ChartCard>

        {/* Ticket volume */}
        <ChartCard
          title="Ticket Volume by Account"
          subtitle={hasTickets ? 'Total tickets across all categories' : undefined}
        >
          {!hasTickets ? (
            <ChartEmpty message="No ticket data yet — upload Ticket Data Excel via Settings → Import" />
          ) : (
            <div className="chart-wrap">
              <Bar data={ticketChartData} options={barOpts('Account', 'Volume')} />
            </div>
          )}
        </ChartCard>

        {/* FTE by account */}
        <ChartCard
          title="FTE Allocation by Account"
          subtitle="Billable FTE per account"
        >
          {summaries.length === 0 ? (
            <ChartEmpty message="No account data available" />
          ) : (
            <div className="chart-wrap">
              <Bar data={fteChartData} options={barOpts('Account', 'FTE')} />
            </div>
          )}
        </ChartCard>

        {/* Scope coverage */}
        <ChartCard
          title="Scope Coverage by Account"
          subtitle={`Activities in scope (of ${totalActs} total)`}
        >
          {summaries.length === 0 ? (
            <ChartEmpty message="No account data available" />
          ) : (
            <div className="chart-wrap">
              <Bar data={scopeChartData} options={barOpts('Account', 'Activities')} />
            </div>
          )}
        </ChartCard>

      </div>

      {/* ── Account table ────────────────────────────────────────────── */}
      <div className="card" style={{ padding: 0 }}>
        <div className="section-header" style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)', marginBottom: 0 }}>
          <span className="section-title">Account Summary</span>
          <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
            {summaries.length} account{summaries.length !== 1 ? 's' : ''} · click row to view full detail
          </span>
        </div>

        {summaries.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--txt-muted)', fontSize: '0.85rem' }}>
            No accounts found. Import an Operations Overview Excel file to get started.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Account', 'Status', 'FTE', 'Activities', 'Automations', 'Cloud Resources', 'Contract Type'].map(col => (
                    <th key={col} style={{
                      padding: '0.65rem 1rem',
                      textAlign: ['FTE','Activities','Automations','Cloud Resources'].includes(col) ? 'right' : 'left',
                      fontSize: '0.69rem',
                      fontWeight: 600,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      color: 'var(--txt-muted)',
                      borderBottom: '1px solid var(--border)',
                      whiteSpace: 'nowrap',
                    }}>
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summaries.map(acc => (
                  <AccountRow
                    key={acc.id}
                    account={acc}
                    onClick={() => navigate(`/accounts/${acc.id}`)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
