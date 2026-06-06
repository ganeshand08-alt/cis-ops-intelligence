import React, { useEffect, useState, useCallback } from 'react'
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
import { getAccounts, getCloudEstate } from '../api/client.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend)

const PALETTE = [
  '#E07055', '#C8893C', '#F08872', '#DCA563',
  '#A8432A', '#966010', '#F4A58A', '#E8C088',
]

// Cloud provider colours — warm theme
const PROVIDER_META = {
  AWS:   { color: '#f97316', bg: 'rgba(249,115,22,0.14)', icon: '⬡', label: 'AWS' },
  Azure: { color: '#5b8fe0', bg: 'rgba(91,143,224,0.14)', icon: '△', label: 'Azure' },
  Other: { color: 'rgba(245,237,232,0.38)', bg: 'rgba(255,248,244,0.07)', icon: '☁', label: 'Other' },
}

// ─── KPI helpers ──────────────────────────────────────────────────────────────
function isCompute(name) {
  const n = name.toUpperCase()
  return (
    (n.includes('EC2') || n.includes('VM') || n.includes('VMSS') || n.includes('INSTANCE')) &&
    !n.includes('ECS') &&
    !n.includes('CONTAINER')
  )
}
function isContainer(name) {
  const n = name.toUpperCase()
  return n.includes('ECS') || n.includes('CONTAINER') || n.includes('K8S')
}
function isDatabase(name) {
  const n = name.toUpperCase()
  return n.includes('RDS') || n.includes('DATABASE') || n.includes('DB')
}
function isStorage(name) {
  const n = name.toUpperCase()
  return n.includes('FSX') || n.includes('S3') || n.includes('BLOB') || n.includes('STORAGE')
}

// ─── Chart legend ─────────────────────────────────────────────────────────────
function ChartLegend({ items }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', marginTop: '0.75rem' }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <span style={{
            width: 10, height: 10, borderRadius: '50%',
            background: item.color, flexShrink: 0,
          }} />
          <span style={{ fontSize: '0.72rem', color: 'rgba(245,237,232,0.62)' }}>{item.label}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Chart empty ──────────────────────────────────────────────────────────────
function ChartEmpty({ message }) {
  return (
    <div className="chart-empty">
      <span style={{ fontSize: '1.6rem', opacity: 0.35 }}>📊</span>
      <span style={{ fontSize: '0.8rem', color: 'rgba(245,237,232,0.62)', textAlign: 'center' }}>
        {message || 'No data yet'}
      </span>
    </div>
  )
}

// ─── Chart card wrapper ───────────────────────────────────────────────────────
function ChartCard({ title, subtitle, children, style }) {
  return (
    <div className="glass rounded-2xl p-5 mb-4" style={style}>
      <div style={{ marginBottom: '0.85rem' }}>
        <p style={{ fontSize: '0.92rem', fontWeight: 600, color: '#F5EDE8', marginBottom: '0.2rem' }}>{title}</p>
        {subtitle && <p style={{ fontSize: '0.75rem', color: 'rgba(245,237,232,0.38)' }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

// ─── Expandable detail row ────────────────────────────────────────────────────
function EstateTableRow({ account, resources, compute, containers, databases, storage, other, total }) {
  const [expanded, setExpanded] = useState(false)

  const hasPlatform = (platform) => resources.some(r => r.cloud_layer === platform)
  const displayPlatform = hasPlatform('Azure') && hasPlatform('AWS') ? 'Multi-Cloud'
    : hasPlatform('Azure') ? 'Azure'
    : hasPlatform('AWS') ? 'AWS'
    : (account.cloud_primary || 'AWS')

  const cloudBadgeColor = displayPlatform === 'AWS'
    ? '#f97316'
    : displayPlatform === 'Azure'
    ? '#5b8fe0'
    : displayPlatform === 'GCP'
    ? '#52d48a'
    : displayPlatform === 'Multi-Cloud'
    ? '#E07055'
    : 'rgba(245,237,232,0.38)'

  return (
    <>
      <tr
        onClick={() => setExpanded(e => !e)}
        style={{
          cursor: 'pointer',
          background: expanded ? 'rgba(224,112,85,0.06)' : 'transparent',
          transition: 'background 0.15s',
        }}
      >
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{
              width: 30, height: 30, borderRadius: 8,
              background: 'rgba(224,112,85,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.75rem', fontWeight: 700, color: '#E07055',
              flexShrink: 0,
            }}>
              {account.name?.[0]?.toUpperCase() || '?'}
            </span>
            <div>
              <div style={{ fontWeight: 600, color: '#F5EDE8', fontSize: '0.82rem' }}>{account.name}</div>
              <div style={{ fontSize: '0.68rem', color: 'rgba(245,237,232,0.38)' }}>{expanded ? '▲ collapse' : '▼ expand'}</div>
            </div>
          </div>
        </td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)' }}>
          <span style={{
            display: 'inline-block',
            padding: '0.15rem 0.55rem',
            borderRadius: 20,
            fontSize: '0.7rem',
            fontWeight: 600,
            background: 'rgba(255,248,244,0.07)',
            color: cloudBadgeColor,
          }}>
            {displayPlatform}
          </span>
        </td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)', textAlign: 'right', color: '#F5EDE8' }}>{compute.toLocaleString()}</td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)', textAlign: 'right', color: '#F5EDE8' }}>{containers.toLocaleString()}</td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)', textAlign: 'right', color: '#F5EDE8' }}>{databases.toLocaleString()}</td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)', textAlign: 'right', color: '#F5EDE8' }}>{storage.toLocaleString()}</td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)', textAlign: 'right', color: 'rgba(245,237,232,0.62)' }}>{other.toLocaleString()}</td>
        <td style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(255,248,244,0.05)', textAlign: 'right', fontWeight: 700, color: '#E07055' }}>{total.toLocaleString()}</td>
      </tr>
      {expanded && resources.length > 0 && (
        <tr>
          <td colSpan={8} style={{ padding: 0 }}>
            <div style={{
              background: 'rgba(255,248,244,0.03)',
              borderTop: '1px solid rgba(255,248,244,0.08)',
              borderBottom: '1px solid rgba(255,248,244,0.08)',
              padding: '0.85rem 1.25rem',
            }}>
              {(() => {
                const providerColors = { AWS: '#f97316', Azure: '#5b8fe0', Other: 'rgba(245,237,232,0.38)' }
                const groups = {}
                resources.forEach(r => {
                  const layer = (r.cloud_layer || '').toUpperCase()
                  const key = layer.includes('AWS') ? 'AWS' : layer.includes('AZURE') ? 'Azure' : 'Other'
                  if (!groups[key]) groups[key] = []
                  groups[key].push(r)
                })
                const keys = Object.keys(groups)
                return (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: keys.length > 1 ? `repeat(${keys.length}, 1fr)` : '1fr',
                    gap: '1.25rem',
                  }}>
                    {keys.map(provider => (
                      <div key={provider}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                          <span style={{
                            width: 8, height: 8, borderRadius: 2,
                            background: providerColors[provider],
                            display: 'inline-block', flexShrink: 0,
                          }} />
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 700,
                            textTransform: 'uppercase', letterSpacing: '0.06em',
                            color: providerColors[provider],
                          }}>{provider}</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                          {groups[provider].map((r, i) => (
                            <div key={i} style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr auto',
                              alignItems: 'center',
                              gap: '0.5rem',
                              padding: '0.35rem 0.65rem',
                              background: 'rgba(255,248,244,0.05)',
                              borderRadius: 'var(--radius)',
                              fontSize: '0.78rem',
                              borderLeft: `2px solid ${providerColors[provider]}55`,
                            }}>
                              <span style={{
                                color: 'rgba(245,237,232,0.62)',
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                              }}>{r.resource_type_name}</span>
                              <span style={{
                                fontWeight: 700,
                                color: providerColors[provider],
                                whiteSpace: 'nowrap',
                              }}>{r.quantity.toLocaleString()}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function CloudEstate() {
  const { showToast } = useToast()

  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState(null)
  const [accounts,   setAccounts]   = useState([])
  const [estateMap,  setEstateMap]  = useState({}) // accountId → [{resource_type_name, cloud_layer, quantity}]
  const [activeAcct, setActiveAcct] = useState('all')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const accRes = await getAccounts()
      const accs = accRes.data || []
      setAccounts(accs)

      const results = await Promise.allSettled(
        accs.map(a => getCloudEstate(a.id))
      )

      const map = {}
      results.forEach((res, idx) => {
        const accId = accs[idx].id
        if (res.status === 'fulfilled') {
          const rows = (res.value.data || []).filter(r => r.quantity > 0)
          map[accId] = rows
        } else {
          map[accId] = []
        }
      })
      setEstateMap(map)
    } catch (err) {
      setError(err.message)
      showToast('Failed to load cloud estate: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // ── Filtered accounts ───────────────────────────────────────────────────────
  const filteredAccounts = activeAcct === 'all'
    ? accounts
    : accounts.filter(a => a.id === activeAcct)

  // ── All resources for filtered accounts ────────────────────────────────────
  const allResources = filteredAccounts.flatMap(a => estateMap[a.id] || [])

  // ── KPI totals ──────────────────────────────────────────────────────────────
  const kpiCompute    = allResources.filter(r => isCompute(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
  const kpiContainers = allResources.filter(r => isContainer(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
  const kpiDatabases  = allResources.filter(r => isDatabase(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
  const kpiStorage    = allResources.filter(r => isStorage(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
  const kpiTotal      = allResources.reduce((s, r) => s + r.quantity, 0)

  const hasAnyData = allResources.length > 0

  // ── AWS / Azure / Other split ───────────────────────────────────────────────
  const providerTotals = { AWS: 0, Azure: 0, Other: 0 }
  allResources.forEach(r => {
    const layer = r.cloud_layer || ''
    if (layer.toUpperCase().includes('AWS') || layer === 'AWS') providerTotals.AWS += r.quantity
    else if (layer.toUpperCase().includes('AZURE') || layer === 'Azure') providerTotals.Azure += r.quantity
    else providerTotals.Other += r.quantity
  })
  const providerKeys = Object.keys(providerTotals).filter(k => providerTotals[k] > 0)

  // ── Chart 1: Stacked horizontal bar — top resource types per account ────────
  const typeMap = {}
  allResources.forEach(r => {
    typeMap[r.resource_type_name] = (typeMap[r.resource_type_name] || 0) + r.quantity
  })
  const topTypes = Object.entries(typeMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name]) => name)

  const stackedBarData = {
    labels: filteredAccounts.map(a => a.name),
    datasets: topTypes.map((typeName, i) => ({
      label: typeName,
      data: filteredAccounts.map(a => {
        const rows = estateMap[a.id] || []
        const row = rows.find(r => r.resource_type_name === typeName)
        return row ? row.quantity : 0
      }),
      backgroundColor: PALETTE[i % PALETTE.length],
      borderWidth: 0,
      borderRadius: 2,
    })),
  }

  const stackedBarOpts = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    scales: {
      x: {
        stacked: true,
        ticks: { color: 'rgba(245,237,232,0.55)', font: { family: 'Inter', size: 11 } },
        grid: { color: 'rgba(255,248,244,0.06)' },
      },
      y: {
        stacked: true,
        ticks: { color: 'rgba(245,237,232,0.55)', font: { family: 'Inter', size: 11 } },
        grid: { color: 'rgba(255,248,244,0.06)' },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(14,12,11,0.90)',
        borderColor: 'rgba(255,248,244,0.12)',
        borderWidth: 1,
        titleColor: '#F5EDE8',
        bodyColor: 'rgba(245,237,232,0.70)',
        callbacks: {
          label: (item) => ` ${item.dataset.label}: ${item.raw.toLocaleString()}`,
        },
      },
    },
  }

  // ── Chart 2: Doughnut by cloud provider ─────────────────────────────────────
  const layerMap = {}
  allResources.forEach(r => {
    const raw = r.cloud_layer || 'Other'
    const layer = raw.toUpperCase().includes('AWS') ? 'AWS'
      : raw.toUpperCase().includes('AZURE') ? 'Azure'
      : raw || 'Other'
    layerMap[layer] = (layerMap[layer] || 0) + r.quantity
  })
  const layerLabels = Object.keys(layerMap)
  const layerValues = layerLabels.map(k => layerMap[k])
  const layerColors = layerLabels.map(l =>
    l === 'AWS' ? '#f97316' : l === 'Azure' ? '#5b8fe0' : PALETTE[layerLabels.indexOf(l) % PALETTE.length]
  )

  const doughnutData = {
    labels: layerLabels,
    datasets: [{
      data: layerValues,
      backgroundColor: layerColors,
      borderWidth: 0,
      hoverOffset: 6,
    }],
  }

  const doughnutOpts = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(14,12,11,0.90)',
        borderColor: 'rgba(255,248,244,0.12)',
        borderWidth: 1,
        titleColor: '#F5EDE8',
        bodyColor: 'rgba(245,237,232,0.70)',
        callbacks: {
          label: (item) => ` ${item.label}: ${item.raw.toLocaleString()}`,
        },
      },
    },
  }

  // ── Per-account table data ───────────────────────────────────────────────────
  function accountStats(accountId) {
    const rows = estateMap[accountId] || []
    const compute    = rows.filter(r => isCompute(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
    const containers = rows.filter(r => isContainer(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
    const databases  = rows.filter(r => isDatabase(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
    const storage    = rows.filter(r => isStorage(r.resource_type_name)).reduce((s, r) => s + r.quantity, 0)
    const total      = rows.reduce((s, r) => s + r.quantity, 0)
    const other      = total - compute - containers - databases - storage
    return { compute, containers, databases, storage, other: Math.max(0, other), total, rows }
  }

  if (loading) return <LoadingSpinner message="Loading cloud estate…" />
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

      {/* ── Hero Section ─────────────────────────────────────────── */}
      <div className="hero-glass p-6 mb-6">
        <div className="orb-coral" style={{ position: 'absolute', width: '18rem', height: '18rem', top: '-5rem', right: '-3rem', opacity: 0.5 }} />
        <div className="orb-amber" style={{ position: 'absolute', width: '13rem', height: '13rem', bottom: '-4rem', left: '2rem', opacity: 0.4 }} />
        <div style={{ position: 'relative', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="glass-amber" style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem' }}>☁️</div>
            <div>
              <h1 className="gradient-text" style={{ fontSize: '1.875rem', fontWeight: 700, margin: 0 }}>Cloud Estate</h1>
              <p style={{ color: 'rgba(245,237,232,0.62)', fontSize: '0.875rem', marginTop: '0.125rem' }}>Resource inventory across all cloud accounts</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Big KPI Bento Row ───────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
        {[
          { label: 'Compute VMs',  value: kpiCompute,    icon: '💻', accent: '#E07055' },
          { label: 'Containers',   value: kpiContainers, icon: '📦', accent: '#C8893C' },
          { label: 'Databases',    value: kpiDatabases,  icon: '🗄️', accent: '#5b8fe0' },
          { label: 'Storage',      value: kpiStorage,    icon: '💾', accent: '#DCA563' },
          { label: 'Total Assets', value: kpiTotal,      icon: '☁️', accent: '#52d48a' },
        ].map((k) => (
          <div key={k.label} className="glass" style={{ borderRadius: 16, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{
              width: 42, height: 42, borderRadius: 10,
              background: `${k.accent}18`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.2rem',
            }}>{k.icon}</div>
            <div style={{ fontSize: '2rem', fontWeight: 700, color: '#F5EDE8', lineHeight: 1, letterSpacing: '-0.02em' }}>
              {k.value.toLocaleString()}
            </div>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'rgba(245,237,232,0.62)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {k.label}
            </div>
          </div>
        ))}
      </div>

      {/* ── Cloud Provider Split Bento Row ───────────────────────── */}
      {hasAnyData && providerKeys.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${providerKeys.length}, 1fr) 2fr`,
          gap: '1rem',
          marginBottom: '1.5rem',
        }}>
          {/* Provider KPI cards */}
          {providerKeys.map(provider => {
            const meta = PROVIDER_META[provider] || PROVIDER_META.Other
            const pct = kpiTotal > 0 ? ((providerTotals[provider] / kpiTotal) * 100).toFixed(0) : 0
            return (
              <div key={provider} className="glass" style={{ borderRadius: 16, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', position: 'relative', overflow: 'hidden' }}>
                {/* top accent bar */}
                <div style={{
                  position: 'absolute', top: 0, left: 0, right: 0, height: 3,
                  background: meta.color, borderRadius: '16px 16px 0 0',
                }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '0.5rem' }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: meta.bg,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.1rem', color: meta.color, fontWeight: 700,
                  }}>
                    {provider === 'AWS' ? '⬡' : provider === 'Azure' ? '△' : '☁'}
                  </div>
                  <div>
                    <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#F5EDE8', lineHeight: 1, letterSpacing: '-0.03em' }}>
                      {providerTotals[provider].toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'rgba(245,237,232,0.62)', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: '0.1rem' }}>
                      {meta.label} Resources
                    </div>
                  </div>
                </div>
                {/* Progress bar */}
                <div style={{ marginTop: '0.35rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                    <span style={{ fontSize: '0.68rem', color: 'rgba(245,237,232,0.38)' }}>% of total</span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: meta.color }}>{pct}%</span>
                  </div>
                  <div style={{ height: 5, background: `${meta.color}18`, borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: meta.color, borderRadius: 99 }} />
                  </div>
                </div>
              </div>
            )
          })}

          {/* Multi-cloud split bar */}
          <div className="glass" style={{ borderRadius: 16, padding: '1.25rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#F5EDE8', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Cloud Distribution
            </div>
            {/* Stacked bar */}
            <div style={{ display: 'flex', height: 24, borderRadius: 8, overflow: 'hidden', gap: 2, marginBottom: '0.65rem' }}>
              {providerKeys.map(p => {
                const meta = PROVIDER_META[p] || PROVIDER_META.Other
                const pct = kpiTotal > 0 ? (providerTotals[p] / kpiTotal) * 100 : 0
                return (
                  <div key={p} title={`${meta.label}: ${providerTotals[p].toLocaleString()}`} style={{
                    height: '100%', width: `${pct}%`, background: meta.color,
                    minWidth: pct > 0 ? 6 : 0,
                    borderRadius: 4,
                    transition: 'width 0.3s',
                  }} />
                )
              })}
            </div>
            {/* Legend */}
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              {providerKeys.map(p => {
                const meta = PROVIDER_META[p] || PROVIDER_META.Other
                const pct = kpiTotal > 0 ? ((providerTotals[p] / kpiTotal) * 100).toFixed(0) : 0
                return (
                  <div key={p} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: meta.color, flexShrink: 0 }} />
                    <span style={{ fontSize: '0.72rem', color: 'rgba(245,237,232,0.62)', fontWeight: 500 }}>
                      {meta.label} <strong style={{ color: '#F5EDE8' }}>{pct}%</strong>
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── Account filter chips ──────────────────────────────────────── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem' }}>
        <button
          className={activeAcct === 'all' ? 'glass-coral' : 'glass-sm'}
          style={{
            borderRadius: 20, padding: '0.25rem 0.75rem', fontSize: '0.75rem', fontWeight: 500,
            color: activeAcct === 'all' ? '#F08872' : 'rgba(245,237,232,0.62)',
            cursor: 'pointer', border: 'none', transition: 'all 0.15s',
          }}
          onClick={() => setActiveAcct('all')}
        >
          All Accounts
        </button>
        {accounts.map(a => (
          <button
            key={a.id}
            className={activeAcct === a.id ? 'glass-coral' : 'glass-sm'}
            style={{
              borderRadius: 20, padding: '0.25rem 0.75rem', fontSize: '0.75rem', fontWeight: 500,
              color: activeAcct === a.id ? '#F08872' : 'rgba(245,237,232,0.62)',
              cursor: 'pointer', border: 'none', transition: 'all 0.15s',
            }}
            onClick={() => setActiveAcct(a.id)}
          >
            {a.name}
          </button>
        ))}
      </div>

      {/* ── Empty state ───────────────────────────────────────────────── */}
      {!hasAnyData ? (
        <div className="glass" style={{ borderRadius: 16, padding: '4rem 2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem' }}>
          <span style={{ fontSize: '2.5rem', opacity: 0.3 }}>☁️</span>
          <p style={{ fontSize: '0.9rem', textAlign: 'center', maxWidth: 420, color: 'rgba(245,237,232,0.62)' }}>
            No cloud estate data — import an Operations Overview Excel file via Settings → Import
          </p>
        </div>
      ) : (
        <>
          {/* ── Charts ──────────────────────────────────────────────── */}
          <div className="chart-grid" style={{ marginBottom: '1.5rem', gridTemplateColumns: '2fr 1fr' }}>

            {/* Stacked bar — resources by account */}
            <ChartCard
              title="Resources by Account"
              subtitle="Top resource types stacked per account"
            >
              {filteredAccounts.length === 0 ? (
                <ChartEmpty message="No accounts to display" />
              ) : (
                <>
                  <div className="chart-wrap" style={{ height: Math.max(160, filteredAccounts.length * 44) }}>
                    <Bar data={stackedBarData} options={stackedBarOpts} />
                  </div>
                  <ChartLegend items={topTypes.map((name, i) => ({
                    label: `${name} (${(typeMap[name] || 0).toLocaleString()})`,
                    color: PALETTE[i % PALETTE.length],
                  }))} />
                </>
              )}
            </ChartCard>

            {/* Doughnut — by cloud provider */}
            <ChartCard
              title="By Cloud Provider"
              subtitle="Resource distribution across AWS / Azure"
            >
              {layerLabels.length === 0 ? (
                <ChartEmpty message="No layer data available" />
              ) : (
                <>
                  <div className="chart-wrap" style={{ maxWidth: 220, margin: '0 auto' }}>
                    <Doughnut data={doughnutData} options={doughnutOpts} />
                  </div>
                  <ChartLegend items={layerLabels.map((l, i) => ({
                    label: `${l} (${layerValues[i].toLocaleString()})`,
                    color: layerColors[i],
                  }))} />
                </>
              )}
            </ChartCard>

          </div>

          {/* ── Detail table ────────────────────────────────────────── */}
          <div className="glass" style={{ borderRadius: 16, overflow: 'hidden' }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid rgba(255,248,244,0.08)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#F5EDE8' }}>Estate Detail by Account</span>
              <span style={{ fontSize: '0.78rem', color: 'rgba(245,237,232,0.62)' }}>
                {filteredAccounts.length} account{filteredAccounts.length !== 1 ? 's' : ''} · click row to expand
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Account', 'Cloud Platform', 'Compute', 'Containers', 'DB', 'Storage', 'Other', 'Total'].map(col => (
                      <th key={col} style={{
                        padding: '0.65rem 1rem',
                        textAlign: ['Compute', 'Containers', 'DB', 'Storage', 'Other', 'Total'].includes(col) ? 'right' : 'left',
                        fontSize: '0.69rem',
                        fontWeight: 600,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        color: 'rgba(245,237,232,0.38)',
                        borderBottom: '1px solid rgba(255,248,244,0.08)',
                        whiteSpace: 'nowrap',
                        background: 'rgba(255,248,244,0.04)',
                      }}>
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.map(acc => {
                    const stats = accountStats(acc.id)
                    return (
                      <EstateTableRow
                        key={acc.id}
                        account={acc}
                        resources={stats.rows}
                        compute={stats.compute}
                        containers={stats.containers}
                        databases={stats.databases}
                        storage={stats.storage}
                        other={stats.other}
                        total={stats.total}
                      />
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
