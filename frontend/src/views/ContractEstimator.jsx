import React, { useEffect, useState, useMemo, useCallback } from 'react'
import { getAccounts, getActivities, getEstimate, getAutomations } from '../api/client.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  ArcElement, Tooltip, Legend
} from 'chart.js'
import { Bar, Doughnut } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

// Category icon mapping
const CATEGORY_ICONS = {
  'Incident & ITSM':                    '🚨',
  'Monitoring & Alerting':              '📡',
  'Patching':                           '🔧',
  'Compute (VM / EC2)':                 '💻',
  'Storage (Block / Object / File)':    '💾',
  'Network (VPC / VNet / SG / NSG)':   '🌐',
  'Identity & Access (IAM / AD / RBAC)':'🔑',
  'Security & Compliance':              '🛡️',
  'Backup & DR':                        '♻️',
  'Database (L1 / DBA)':               '🗄️',
  'OS Administration (Win / Linux)':    '🖥️',
  'PaaS & Serverless':                  '☁️',
  'Cost Management':                    '💰',
  'Governance & Process':               '📋',
  'Certificates':                       '🔒',
  'SAP & Specialized App Support':      '⚙️',
}

const CLOUD_RESOURCES = [
  { id: 'ec2',           label: 'EC2 Instances',     cloud: 'AWS'   },
  { id: 'rds',           label: 'RDS Databases',      cloud: 'AWS'   },
  { id: 's3',            label: 'S3 Buckets',         cloud: 'AWS'   },
  { id: 'lambda',        label: 'Lambda Functions',   cloud: 'AWS'   },
  { id: 'eks_nodes',     label: 'EKS Nodes',          cloud: 'AWS'   },
  { id: 'azure_vms',     label: 'Virtual Machines',   cloud: 'Azure' },
  { id: 'azure_sql',     label: 'SQL Databases',      cloud: 'Azure' },
  { id: 'azure_aks',     label: 'AKS Nodes',          cloud: 'Azure' },
  { id: 'azure_storage', label: 'Storage Accounts',   cloud: 'Azure' }
]

const TICKET_TYPES = [
  'Incident L1', 'Incident L2', 'Incident L3',
  'Service Request Standard', 'Service Request Complex',
  'Change Standard', 'Change Emergency',
  'Problem Ticket', 'Monitoring Alert', 'Patching Task',
  'Security/Compliance', 'Backup/Recovery', 'Cost Optimisation'
]

const SKILL_LEVEL_META = {
  l1:  { label: 'L1 Ops',  color: 'rgba(74,222,128,0.75)'   },
  l2:  { label: 'L2 Ops',  color: 'rgba(19,168,158,0.75)'   },
  l3:  { label: 'L3 Eng',  color: 'rgba(167,139,250,0.75)'  },
  sme: { label: 'SME',     color: 'rgba(240,165,0,0.75)'    }
}

// ── Category Toggle Card ────────────────────────────────────
function CategoryCard({ category, activities, selectedActivities, onToggleCategory, onToggleActivity }) {
  const [expanded, setExpanded] = useState(false)
  const icon = CATEGORY_ICONS[category] || '📁'

  const selectedCount = activities.filter((a) => selectedActivities.has(a.id)).length
  const allSelected   = selectedCount === activities.length
  const someSelected  = selectedCount > 0 && !allSelected

  const complexityCount = activities.reduce((acc, a) => {
    acc[a.complexity] = (acc[a.complexity] || 0) + 1
    return acc
  }, {})

  return (
    <div className={`category-card${selectedCount > 0 ? ' active' : ''}`}>
      <div
        className="category-header"
        onClick={() => onToggleCategory(category, activities, !allSelected)}
      >
        {/* Checkbox area */}
        <div
          style={{
            width: 16, height: 16, borderRadius: 4, flexShrink: 0,
            border: `1.5px solid ${allSelected ? 'var(--teal)' : someSelected ? 'var(--teal)' : 'var(--border-med)'}`,
            background: allSelected ? 'var(--teal)' : someSelected ? 'var(--teal-dim)' : 'transparent',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'all 0.15s'
          }}
        >
          {allSelected && <span style={{ color: '#fff', fontSize: '0.65rem', fontWeight: 900 }}>✓</span>}
          {someSelected && !allSelected && <span style={{ color: 'var(--teal)', fontSize: '0.65rem', fontWeight: 900 }}>−</span>}
        </div>

        <span style={{ fontSize: '0.85rem', flexShrink: 0 }}>{icon}</span>
        <span style={{
          flex: 1, minWidth: 0,
          fontSize: '0.75rem', fontWeight: 600,
          color: selectedCount > 0 ? 'var(--txt)' : 'var(--txt-muted)',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          lineHeight: 1,
        }}>
          {category}
        </span>

        {/* Count pill */}
        <span style={{
          fontSize: '0.68rem', fontWeight: 700, padding: '0.1rem 0.4rem',
          borderRadius: '99px',
          background: selectedCount > 0 ? 'var(--teal-dim)' : 'var(--surface4)',
          color: selectedCount > 0 ? 'var(--teal)' : 'var(--txt-faint)',
          border: selectedCount > 0 ? '1px solid rgba(19,168,158,.3)' : '1px solid var(--border-soft)',
          minWidth: 28, textAlign: 'center', flexShrink: 0,
          fontFamily: 'var(--font-mono)'
        }}>
          {selectedCount}/{activities.length}
        </span>

        {/* Expand toggle */}
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v) }}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--txt-faint)', fontSize: '0.65rem', padding: '0 0 0 0.25rem',
            transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s', flexShrink: 0
          }}
        >
          ▼
        </button>
      </div>

      {expanded && (
        <div className="category-activities">
          {/* Complexity breakdown */}
          <div style={{ padding: '0.3rem 0.65rem', display: 'flex', gap: '0.3rem', flexWrap: 'wrap', borderBottom: '1px solid var(--border-soft)' }}>
            {Object.entries(complexityCount).map(([cplx, cnt]) => (
              <span key={cplx} style={{ fontSize: '0.64rem', padding: '0.08rem 0.35rem', borderRadius: '99px', background: 'var(--surface3)', color: 'var(--txt-faint)', fontFamily: 'var(--font-mono)', border: '1px solid var(--border-soft)' }}>
                {cplx} ×{cnt}
              </span>
            ))}
          </div>
          {activities.map((a) => (
            <div
              key={a.id}
              className="category-activity-row"
              onClick={() => onToggleActivity(a.id)}
            >
              <div style={{
                width: 13, height: 13, borderRadius: 3, flexShrink: 0,
                border: `1.5px solid ${selectedActivities.has(a.id) ? 'var(--teal)' : 'var(--border-med)'}`,
                background: selectedActivities.has(a.id) ? 'var(--teal)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                {selectedActivities.has(a.id) && <span style={{ color: '#fff', fontSize: '0.55rem', fontWeight: 900 }}>✓</span>}
              </div>
              <span style={{ fontSize: '0.76rem', color: selectedActivities.has(a.id) ? 'var(--txt)' : 'var(--txt-muted)', flex: 1, lineHeight: 1.35 }}>
                {a.name}
              </span>
              <span style={{ fontSize: '0.62rem', padding: '0.05rem 0.3rem', borderRadius: '4px', background: 'var(--surface3)', color: 'var(--txt-faint)', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
                {a.complexity}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main Estimator ──────────────────────────────────────────
export default function ContractEstimator() {
  const { showToast } = useToast()

  const [accounts, setAccounts]       = useState([])
  const [activities, setActivities]   = useState([])
  const [automations, setAutomations] = useState([])
  const [loading, setLoading]         = useState(true)

  const [estimateLoading, setEstimateLoading] = useState(false)
  const [estimate, setEstimate]               = useState(null)
  const [isDirty, setIsDirty]                 = useState(false)
  const [hasCalculated, setHasCalculated]     = useState(false)
  const [assumptionsOpen, setAssumptionsOpen] = useState(false)

  // Form state
  const [accountName, setAccountName]   = useState('')
  const [primaryCloud, setPrimaryCloud] = useState('AWS')
  const [cloudEstate, setCloudEstate]   = useState(
    Object.fromEntries(CLOUD_RESOURCES.map((r) => [r.id, 0]))
  )
  const [selectedActivities, setSelectedActivities] = useState(new Set())
  const [ticketVols, setTicketVols]   = useState(
    Object.fromEntries(TICKET_TYPES.map((t) => [t, 0]))
  )
  const [automationPct, setAutomationPct] = useState(0)

  const dirty = useCallback(() => setIsDirty(true), [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [accRes, actRes, autoRes] = await Promise.all([
        getAccounts(), getActivities(), getAutomations()
      ])
      setAccounts(accRes.data || [])
      setActivities(actRes.data || [])
      setAutomations(autoRes.data || [])
      // Select all by default
      setSelectedActivities(new Set((actRes.data || []).map((a) => a.id)))
    } catch (err) {
      showToast(`Failed to load: ${err.message}`, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Group activities by category
  const activityGroups = useMemo(() => {
    const groups = {}
    activities.forEach((a) => {
      const cat = a.category_name || a.category || 'Other'
      if (!groups[cat]) groups[cat] = []
      groups[cat].push(a)
    })
    return groups
  }, [activities])

  const applicableAutomations = useMemo(() => {
    return automations.filter((auto) =>
      auto.status === 'Live' &&
      (auto.linked_activities || []).some((la) =>
        selectedActivities.has(la.activity_id || la.id)
      )
    )
  }, [automations, selectedActivities])

  const toggleCategory = useCallback((category, acts, select) => {
    setSelectedActivities((prev) => {
      const next = new Set(prev)
      acts.forEach((a) => select ? next.add(a.id) : next.delete(a.id))
      return next
    })
    dirty()
  }, [dirty])

  const toggleActivity = useCallback((id) => {
    setSelectedActivities((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
    dirty()
  }, [dirty])

  const selectAll  = () => { setSelectedActivities(new Set(activities.map((a) => a.id))); dirty() }
  const clearAll   = () => { setSelectedActivities(new Set()); dirty() }

  const handleCalculate = async () => {
    setEstimateLoading(true)
    setIsDirty(false)
    try {
      const body = {
        account_name:   accountName,
        primary_cloud:  primaryCloud,
        cloud_estate:   cloudEstate,
        activity_ids:   [...selectedActivities],
        ticket_volumes: ticketVols,
        automation_pct: automationPct,
        use_benchmarks: true
      }
      const res = await getEstimate(body)
      setEstimate(res.data)
      setHasCalculated(true)
    } catch (err) {
      showToast(`Estimate failed: ${err.message}`, 'error')
      setEstimate(null)
    } finally {
      setEstimateLoading(false)
    }
  }

  const handleExport = () => {
    const html = buildExportHTML({ accountName, primaryCloud, estimate, applicableAutomations })
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${accountName || 'estimate'}_contract_estimate.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <LoadingSpinner message="Loading estimator…" />

  const skillMixEntries = estimate?.skill_mix
    ? Object.entries(estimate.skill_mix).filter(([, v]) => v > 0)
    : []

  const totalTickets = Object.values(ticketVols).reduce((s, v) => s + v, 0)

  return (
    <div className="view animate-fade-in">
      <div className="view-header">
        <h1>Contract Estimator</h1>
        <p>Configure account profile and scope, then calculate FTE requirements.</p>
      </div>

      <div className="estimator-layout">

        {/* ── LEFT PANEL ─────────────────────────────── */}
        <div className="estimator-panel">

          {/* Step 1 — Account Profile */}
          <StepCard step="1" title="Account Profile">
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label className="form-label">Account Name</label>
              <input className="form-input" value={accountName}
                onChange={(e) => { setAccountName(e.target.value); dirty() }}
                placeholder="e.g. Contoso Ltd" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Primary Cloud</label>
              <select className="form-select" value={primaryCloud}
                onChange={(e) => { setPrimaryCloud(e.target.value); dirty() }}>
                <option>AWS</option>
                <option>Azure</option>
                <option>Both</option>
              </select>
            </div>
          </StepCard>

          {/* Step 2 — Cloud Estate */}
          <StepCard step="2" title="Cloud Estate">
            {['AWS', 'Azure']
              .filter((c) => primaryCloud === 'Both' || primaryCloud === c)
              .map((cloud) => (
                <div key={cloud} style={{ marginBottom: '0.75rem' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--txt-faint)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.4rem' }}>
                    {cloud}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: '0.3rem 0.5rem', alignItems: 'center' }}>
                    {CLOUD_RESOURCES.filter((r) => r.cloud === cloud).map((r) => (
                      <React.Fragment key={r.id}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', lineHeight: 1.2 }}>{r.label}</label>
                        <input className="num-input" type="number" min="0"
                          style={{ width: '100%' }}
                          value={cloudEstate[r.id] || ''} placeholder="0"
                          onChange={(e) => {
                            setCloudEstate((p) => ({ ...p, [r.id]: parseInt(e.target.value) || 0 }))
                            dirty()
                          }} />
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
          </StepCard>

          {/* Step 3 — Scope Selection (Category cards) */}
          <StepCard step="3" title="Scope Selection"
            badge={`${selectedActivities.size} / ${activities.length} activities`}
          >
            {/* Quick actions */}
            <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <button className="btn" style={{ fontSize: '0.73rem', padding: '0.25rem 0.6rem' }} onClick={selectAll}>Select All</button>
              <button className="btn btn-ghost" style={{ fontSize: '0.73rem', padding: '0.25rem 0.6rem' }} onClick={clearAll}>Clear All</button>
            </div>

            {/* Category toggle cards */}
            <div className="category-grid">
              {Object.entries(activityGroups).map(([cat, acts]) => (
                <CategoryCard
                  key={cat}
                  category={cat}
                  activities={acts}
                  selectedActivities={selectedActivities}
                  onToggleCategory={toggleCategory}
                  onToggleActivity={toggleActivity}
                />
              ))}
            </div>
          </StepCard>

          {/* Step 4 — Ticket Volume */}
          <StepCard step="4" title="Ticket Volume"
            badge={totalTickets > 0 ? `${totalTickets}/mo` : 'monthly'}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: '0.3rem 0.5rem', alignItems: 'center' }}>
              {TICKET_TYPES.map((t) => (
                <React.Fragment key={t}>
                  <label style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', lineHeight: 1.2 }}>{t}</label>
                  <input className="num-input" type="number" min="0"
                    style={{ width: '100%' }}
                    value={ticketVols[t] || ''} placeholder="0"
                    onChange={(e) => {
                      setTicketVols((p) => ({ ...p, [t]: parseInt(e.target.value) || 0 }))
                      dirty()
                    }} />
                </React.Fragment>
              ))}
            </div>
          </StepCard>

          {/* Step 5 — Automation */}
          <StepCard step="5" title="Automation Coverage">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <label className="form-label">Automation offset</label>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem', fontWeight: 700, color: 'var(--teal)' }}>
                  {automationPct}%
                </span>
              </div>
              <input type="range" min="0" max="100" value={automationPct}
                onChange={(e) => { setAutomationPct(parseInt(e.target.value)); dirty() }}
                style={{ width: '100%', accentColor: 'var(--teal)', cursor: 'pointer' }} />
              <p style={{ fontSize: '0.72rem', color: 'var(--txt-faint)', marginTop: '0.35rem' }}>
                Reduces activity &amp; cloud FTE by this percentage, reflecting automation already in place.
              </p>
            </div>
          </StepCard>

          {/* CALCULATE BUTTON */}
          <div style={{ position: 'sticky', bottom: '0.5rem', paddingTop: '0.5rem' }}>
            <button
              className="btn btn-teal"
              style={{ width: '100%', justifyContent: 'center', fontSize: '0.88rem', padding: '0.75rem 1rem', fontWeight: 700 }}
              onClick={handleCalculate}
              disabled={estimateLoading}
            >
              {estimateLoading
                ? '⏳  Calculating…'
                : hasCalculated
                  ? '↻  Recalculate Estimate'
                  : '⚡  Calculate Estimate'}
            </button>
            {isDirty && hasCalculated && (
              <div style={{ marginTop: '0.35rem', textAlign: 'center', fontSize: '0.7rem', color: 'var(--amber)', opacity: 0.9 }}>
                ⚠ Form changed — click Recalculate to update
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT PANEL ─────────────────────────────── */}
        <div className="results-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.1rem' }}>
            <h2 style={{ fontSize: '1.05rem' }}>Estimate Results</h2>
            <button className="btn" style={{ fontSize: '0.78rem' }}
              onClick={handleExport} disabled={!estimate || estimateLoading}>
              ↓ Export HTML
            </button>
          </div>

          {/* Empty state */}
          {!hasCalculated && !estimateLoading && (
            <div className="card-sm" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '1rem', opacity: 0.5 }}>⚙️</div>
              <p style={{ fontSize: '0.88rem', marginBottom: '0.3rem' }}>Configure the form on the left,</p>
              <p style={{ fontSize: '0.88rem' }}>then click <strong style={{ color: 'var(--teal)' }}>Calculate Estimate</strong>.</p>
            </div>
          )}

          {/* Spinner */}
          {estimateLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4rem', gap: '1rem', color: 'var(--txt-muted)' }}>
              <div style={{ width: '28px', height: '28px', border: '3px solid var(--border)', borderTop: '3px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
              <span style={{ fontSize: '0.85rem' }}>Calculating FTE estimate…</span>
            </div>
          )}

          {/* Stale warning */}
          {estimate && isDirty && !estimateLoading && (
            <div style={{ background: 'rgba(240,165,0,.08)', border: '1px solid rgba(240,165,0,.25)', borderRadius: 'var(--radius)', padding: '0.5rem 0.85rem', marginBottom: '1rem', fontSize: '0.78rem', color: 'rgba(240,165,0,.9)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              ⚠ Form changed — click <strong>Recalculate</strong> to update.
            </div>
          )}

          {/* Results */}
          {estimate && !estimateLoading && (
            <div className="animate-fade-in">

              {/* Hero FTE card */}
              <div className="card-sm" style={{ marginBottom: '1rem', background: 'linear-gradient(135deg, var(--surface) 0%, rgba(19,168,158,.04) 100%)', borderColor: 'rgba(19,168,158,.2)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--txt-muted)', marginBottom: '0.35rem' }}>
                      Estimated FTE Required
                    </div>
                    <div className="fte-hero">
                      {typeof estimate.total_fte === 'number' ? estimate.total_fte.toFixed(1) : '—'}
                    </div>
                    {estimate.confidence_low != null && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', marginTop: '0.3rem' }}>
                        Range: {estimate.confidence_low.toFixed(1)} – {estimate.confidence_high.toFixed(1)} FTE
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', paddingBottom: '0.2rem' }}>
                    {accountName && (
                      <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--txt)', fontFamily: 'var(--font-display)' }}>
                        {accountName}
                      </div>
                    )}
                    <div style={{ fontSize: '0.72rem', color: 'var(--txt-faint)', marginTop: '0.15rem' }}>
                      {primaryCloud} · {selectedActivities.size} activities
                    </div>
                  </div>
                </div>
              </div>

              {/* Breakdown */}
              {estimate.breakdown && (
                <div className="card-sm" style={{ marginBottom: '1rem' }}>
                  <div className="section-title" style={{ marginBottom: '1rem' }}>FTE Breakdown</div>
                  <div style={{ height: '180px', marginBottom: '1rem' }}>
                    <Bar
                      data={{
                        labels: ['FTE Components'],
                        datasets: [
                          { label: 'Activities',  data: [estimate.breakdown.activity_fte || 0],              backgroundColor: 'rgba(19,168,158,0.75)',  borderRadius: 4 },
                          { label: 'Cloud Estate', data: [estimate.breakdown.cloud_fte || 0],                backgroundColor: 'rgba(167,139,250,0.75)', borderRadius: 4 },
                          { label: 'Tickets',      data: [estimate.breakdown.ticket_fte || 0],               backgroundColor: 'rgba(240,165,0,0.75)',   borderRadius: 4 },
                          { label: 'Overhead',     data: [estimate.breakdown.overhead_fte || 0],             backgroundColor: 'rgba(161,161,170,0.45)', borderRadius: 4 },
                          { label: '− Automation', data: [-(estimate.breakdown.automation_savings_fte || 0)],backgroundColor: 'rgba(248,113,113,0.6)',  borderRadius: 4 }
                        ]
                      }}
                      options={{
                        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
                        plugins: {
                          legend: { position: 'bottom', labels: { color: '#a1a1aa', font: { size: 10 }, boxWidth: 10, padding: 12 } },
                          tooltip: { callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${Math.abs(ctx.raw).toFixed(2)} FTE` } }
                        },
                        scales: {
                          x: { stacked: true, grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { color: '#71717a', callback: (v) => Math.abs(v).toFixed(1) } },
                          y: { stacked: true, grid: { display: false }, ticks: { color: '#71717a' } }
                        }
                      }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.25rem 1.5rem' }}>
                    {[
                      { label: 'Activities',    value: estimate.breakdown.activity_fte,             color: 'rgba(19,168,158,.9)'  },
                      { label: 'Cloud Estate',  value: estimate.breakdown.cloud_fte,                color: 'rgba(167,139,250,.9)' },
                      { label: 'Tickets',       value: estimate.breakdown.ticket_fte,               color: 'rgba(240,165,0,.9)'   },
                      { label: 'Overhead',      value: estimate.breakdown.overhead_fte,             color: 'rgba(161,161,170,.7)' },
                      { label: '− Automation',  value: -(estimate.breakdown.automation_savings_fte || 0), color: 'rgba(248,113,113,.9)' }
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', padding: '0.2rem 0', borderBottom: '1px solid var(--border-soft)' }}>
                        <span style={{ color: 'var(--txt-muted)' }}>{label}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color, fontWeight: 600 }}>
                          {value != null ? (value >= 0 ? '+' : '') + Number(value).toFixed(2) : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skill Mix */}
              {skillMixEntries.length > 0 && (
                <div className="card-sm" style={{ marginBottom: '1rem' }}>
                  <div className="section-title" style={{ marginBottom: '1rem' }}>Recommended Skill Mix</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    <div style={{ width: '130px', height: '130px', flexShrink: 0 }}>
                      <Doughnut
                        data={{
                          labels: skillMixEntries.map(([k]) => SKILL_LEVEL_META[k]?.label || k.toUpperCase()),
                          datasets: [{
                            data: skillMixEntries.map(([, v]) => v),
                            backgroundColor: skillMixEntries.map(([k]) => SKILL_LEVEL_META[k]?.color || 'rgba(161,161,170,.5)'),
                            borderWidth: 2, borderColor: 'var(--surface)'
                          }]
                        }}
                        options={{
                          responsive: true, maintainAspectRatio: false, cutout: '62%',
                          plugins: {
                            legend: { display: false },
                            tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${Number(ctx.raw).toFixed(2)} FTE` } }
                          }
                        }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      {skillMixEntries.map(([key, fte]) => {
                        const meta = SKILL_LEVEL_META[key] || { label: key.toUpperCase(), color: '#71717a' }
                        const pct  = estimate.total_fte > 0 ? (fte / estimate.total_fte * 100).toFixed(0) : 0
                        return (
                          <div key={key} style={{ marginBottom: '0.55rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', marginBottom: '0.2rem' }}>
                              <span style={{ color: 'var(--txt-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: meta.color, flexShrink: 0 }} />
                                {meta.label}
                              </span>
                              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--txt)', fontWeight: 600 }}>
                                {Number(fte).toFixed(2)} <span style={{ color: 'var(--txt-faint)', fontSize: '0.7rem' }}>({pct}%)</span>
                              </span>
                            </div>
                            <div style={{ height: '4px', borderRadius: '2px', background: 'var(--surface3)', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${pct}%`, background: meta.color, borderRadius: '2px', transition: 'width 0.5s ease' }} />
                            </div>
                          </div>
                        )
                      })}
                      <div style={{ marginTop: '0.6rem', paddingTop: '0.4rem', borderTop: '1px solid var(--border-soft)', display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                        <span style={{ fontWeight: 700, color: 'var(--txt)' }}>Total</span>
                        <span style={{ fontWeight: 700, color: 'var(--teal)', fontFamily: 'var(--font-mono)' }}>
                          {estimate.total_fte?.toFixed(2)} FTE
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Applicable Automations */}
              {applicableAutomations.length > 0 && (
                <div className="card-sm" style={{ marginBottom: '1rem' }}>
                  <div className="section-title" style={{ marginBottom: '0.75rem' }}>
                    Applicable Live Automations ({applicableAutomations.length})
                  </div>
                  {applicableAutomations.map((auto) => (
                    <div key={auto.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.35rem 0.6rem', background: 'var(--surface2)', borderRadius: 'var(--radius)', marginBottom: '0.3rem', border: '1px solid var(--border-soft)' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--txt)' }}>{auto.name}</span>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        {auto.automation_type && <span className="badge" style={{ fontSize: '0.66rem' }}>{auto.automation_type}</span>}
                        {auto.roi?.hours_saved_monthly > 0 && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--teal)', fontFamily: 'var(--font-mono)' }}>
                            {auto.roi.hours_saved_monthly}h/mo
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Assumptions (collapsed) */}
              {estimate.assumptions?.length > 0 && (
                <div className="card-sm">
                  <button
                    onClick={() => setAssumptionsOpen((v) => !v)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--txt-muted)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: 0, width: '100%' }}
                  >
                    <span style={{ transition: 'transform 0.2s', transform: assumptionsOpen ? 'rotate(90deg)' : 'rotate(0deg)', fontSize: '0.6rem' }}>▶</span>
                    Assumptions &amp; Notes ({estimate.assumptions.length})
                  </button>
                  {assumptionsOpen && (
                    <ul style={{ marginTop: '0.75rem', paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      {estimate.assumptions.map((a, i) => (
                        <li key={i} style={{ fontSize: '0.76rem', color: 'var(--txt-muted)' }}>{a}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Step Card wrapper ────────────────────────────────────────
function StepCard({ step, title, badge, children }) {
  return (
    <div className="card-sm" style={{ marginBottom: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <div style={{
            width: 22, height: 22, borderRadius: '50%',
            background: 'var(--teal-dim)', border: '1.5px solid rgba(19,168,158,.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.65rem', fontWeight: 800, color: 'var(--teal)', flexShrink: 0,
            fontFamily: 'var(--font-mono)'
          }}>
            {step}
          </div>
          <span className="section-title" style={{ color: 'var(--txt-muted)' }}>{title}</span>
        </div>
        {badge && (
          <span style={{ fontSize: '0.68rem', color: 'var(--txt-faint)', fontFamily: 'var(--font-mono)' }}>
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

// ── Export HTML ──────────────────────────────────────────────
function buildExportHTML({ accountName, primaryCloud, estimate, applicableAutomations }) {
  const bd = estimate?.breakdown || {}
  const sm = estimate?.skill_mix  || {}
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Contract Estimate — ${accountName || 'New Account'}</title>
<style>
  body { font-family: 'Segoe UI', sans-serif; max-width: 860px; margin: 40px auto; padding: 24px; color: #18181b; }
  h1 { color: #13A89E; margin-bottom: 4px; }
  h2 { color: #0B2545; border-bottom: 2px solid #13A89E; padding-bottom: 6px; margin: 28px 0 12px; font-size: 1rem; }
  .meta { color: #71717a; font-size: 13px; margin-bottom: 24px; }
  .fte { font-size: 60px; font-weight: 900; color: #13A89E; line-height: 1; }
  .range { font-size: 13px; color: #71717a; margin-top: 6px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  td, th { padding: 9px 14px; border: 1px solid #e4e4e7; text-align: left; font-size: 13px; }
  th { background: #f4f4f5; font-weight: 600; color: #3f3f46; }
  .neg { color: #ef4444; }
  .auto-chip { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: 12px; background: #e0f7f5; color: #13A89E; margin: 2px; border: 1px solid #b2e8e5; }
  @media print { body { margin: 20px; } }
</style>
</head>
<body>
<h1>CIS Operations Intelligence</h1>
<h2>Contract Estimate</h2>
<div class="meta">Account: <strong>${accountName || 'New Account'}</strong> &nbsp;|&nbsp; Cloud: ${primaryCloud} &nbsp;|&nbsp; Generated: ${new Date().toLocaleDateString()}</div>
${estimate ? `
<div class="fte">${typeof estimate.total_fte === 'number' ? estimate.total_fte.toFixed(1) : '—'} FTE</div>
${estimate.confidence_low != null ? `<div class="range">Range: ${estimate.confidence_low.toFixed(1)} – ${estimate.confidence_high.toFixed(1)} FTE</div>` : ''}
<h2>FTE Breakdown</h2>
<table>
  <tr><th>Component</th><th>FTE</th></tr>
  <tr><td>Activities</td><td>${(bd.activity_fte || 0).toFixed(2)}</td></tr>
  <tr><td>Cloud Estate</td><td>${(bd.cloud_fte || 0).toFixed(2)}</td></tr>
  <tr><td>Tickets</td><td>${(bd.ticket_fte || 0).toFixed(2)}</td></tr>
  <tr><td>Overhead</td><td>${(bd.overhead_fte || 0).toFixed(2)}</td></tr>
  <tr><td>Automation Savings</td><td class="neg">-${(bd.automation_savings_fte || 0).toFixed(2)}</td></tr>
  <tr style="font-weight:bold;background:#f4f4f5"><td>Total</td><td>${(estimate.total_fte || 0).toFixed(2)}</td></tr>
</table>
${Object.keys(sm).length > 0 ? `
<h2>Recommended Skill Mix</h2>
<table>
  <tr><th>Level</th><th>FTE</th><th>%</th></tr>
  ${Object.entries(sm).map(([k, v]) => `<tr><td>${k.toUpperCase()}</td><td>${Number(v).toFixed(2)}</td><td>${estimate.total_fte > 0 ? (v/estimate.total_fte*100).toFixed(0) : 0}%</td></tr>`).join('')}
</table>` : ''}
${estimate.assumptions?.length > 0 ? `
<h2>Assumptions</h2>
<ul>${estimate.assumptions.map((a) => `<li style="font-size:12px;margin:4px 0;color:#52525b">${a}</li>`).join('')}</ul>` : ''}
` : '<p>No estimate data.</p>'}
${applicableAutomations.length > 0 ? `
<h2>Applicable Live Automations (${applicableAutomations.length})</h2>
<p>${applicableAutomations.map((a) => `<span class="auto-chip">${a.name}</span>`).join('')}</p>` : ''}
<p style="margin-top:48px;color:#a1a1aa;font-size:11px;">Generated by CIS Operations Intelligence · UST Cloud Infrastructure Services · ${new Date().toISOString()}</p>
</body></html>`
}
