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
  l1:  { label: 'L1 Ops',  color: 'rgba(82,212,138,0.75)'   },
  l2:  { label: 'L2 Ops',  color: 'rgba(91,143,224,0.75)'   },
  l3:  { label: 'L3 Eng',  color: 'rgba(224,112,85,0.75)'   },
  sme: { label: 'SME',     color: 'rgba(200,137,60,0.85)'   }
}

// Warm palette for charts
const WARM_PALETTE = ['#E07055','#C8893C','#F08872','#DCA563','#A8432A','#966010','#F4A58A','#E8C088']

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
    <div style={{
      background: selectedCount > 0 ? 'rgba(224,112,85,0.06)' : 'rgba(255,248,244,0.03)',
      border: `1px solid ${selectedCount > 0 ? 'rgba(224,112,85,0.20)' : 'rgba(255,248,244,0.08)'}`,
      borderRadius: 'var(--radius-lg)',
      overflow: 'hidden',
      transition: 'all 0.15s',
    }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.65rem', cursor: 'pointer' }}
        onClick={() => onToggleCategory(category, activities, !allSelected)}
      >
        {/* Checkbox */}
        <div style={{
          width: 16, height: 16, borderRadius: 4, flexShrink: 0,
          border: `1.5px solid ${allSelected ? '#E07055' : someSelected ? '#E07055' : 'rgba(255,248,244,0.20)'}`,
          background: allSelected ? '#E07055' : someSelected ? 'rgba(224,112,85,0.14)' : 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'all 0.15s'
        }}>
          {allSelected && <span style={{ color: '#fff', fontSize: '0.65rem', fontWeight: 900 }}>✓</span>}
          {someSelected && !allSelected && <span style={{ color: '#E07055', fontSize: '0.65rem', fontWeight: 900 }}>−</span>}
        </div>

        <span style={{ fontSize: '0.85rem', flexShrink: 0 }}>{icon}</span>
        <span style={{
          flex: 1, minWidth: 0,
          fontSize: '0.75rem', fontWeight: 600,
          color: selectedCount > 0 ? '#F5EDE8' : 'rgba(245,237,232,0.62)',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          lineHeight: 1,
        }}>
          {category}
        </span>

        {/* Count pill */}
        <span style={{
          fontSize: '0.68rem', fontWeight: 700, padding: '0.1rem 0.4rem',
          borderRadius: '99px',
          background: selectedCount > 0 ? 'rgba(224,112,85,0.14)' : 'rgba(255,248,244,0.06)',
          color: selectedCount > 0 ? '#F08872' : 'rgba(245,237,232,0.38)',
          border: selectedCount > 0 ? '1px solid rgba(224,112,85,0.25)' : '1px solid rgba(255,248,244,0.08)',
          minWidth: 28, textAlign: 'center', flexShrink: 0,
        }}>
          {selectedCount}/{activities.length}
        </span>

        {/* Expand toggle */}
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded((v) => !v) }}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'rgba(245,237,232,0.38)', fontSize: '0.65rem', padding: '0 0 0 0.25rem',
            transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s', flexShrink: 0
          }}
        >
          ▼
        </button>
      </div>

      {expanded && (
        <div style={{ borderTop: '1px solid rgba(255,248,244,0.06)' }}>
          {/* Complexity breakdown */}
          <div style={{ padding: '0.3rem 0.65rem', display: 'flex', gap: '0.3rem', flexWrap: 'wrap', borderBottom: '1px solid rgba(255,248,244,0.05)' }}>
            {Object.entries(complexityCount).map(([cplx, cnt]) => (
              <span key={cplx} style={{ fontSize: '0.64rem', padding: '0.08rem 0.35rem', borderRadius: '99px', background: 'rgba(255,248,244,0.06)', color: 'rgba(245,237,232,0.38)', border: '1px solid rgba(255,248,244,0.08)' }}>
                {cplx} ×{cnt}
              </span>
            ))}
          </div>
          {activities.map((a) => (
            <div
              key={a.id}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0.65rem', cursor: 'pointer', borderBottom: '1px solid rgba(255,248,244,0.04)' }}
              onClick={() => onToggleActivity(a.id)}
            >
              <div style={{
                width: 13, height: 13, borderRadius: 3, flexShrink: 0,
                border: `1.5px solid ${selectedActivities.has(a.id) ? '#E07055' : 'rgba(255,248,244,0.20)'}`,
                background: selectedActivities.has(a.id) ? '#E07055' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                {selectedActivities.has(a.id) && <span style={{ color: '#fff', fontSize: '0.55rem', fontWeight: 900 }}>✓</span>}
              </div>
              <span style={{ fontSize: '0.76rem', color: selectedActivities.has(a.id) ? '#F5EDE8' : 'rgba(245,237,232,0.55)', flex: 1, lineHeight: 1.35 }}>
                {a.name}
              </span>
              <span style={{ fontSize: '0.62rem', padding: '0.05rem 0.3rem', borderRadius: '4px', background: 'rgba(255,248,244,0.06)', color: 'rgba(245,237,232,0.38)', flexShrink: 0 }}>
                {a.complexity}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Step Card wrapper ────────────────────────────────────────
function StepCard({ step, title, badge, children }) {
  return (
    <div className="glass" style={{ borderRadius: 'var(--radius-lg)', padding: '1.5rem', marginBottom: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem', paddingBottom: '0.75rem', borderBottom: '1px solid rgba(255,248,244,0.08)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <div style={{
            width: 22, height: 22, borderRadius: '50%',
            background: 'rgba(224,112,85,0.14)', border: '1.5px solid rgba(224,112,85,0.30)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.65rem', fontWeight: 800, color: '#F08872', flexShrink: 0,
          }}>
            {step}
          </div>
          <span style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#F5EDE8' }}>{title}</span>
        </div>
        {badge && (
          <span style={{ fontSize: '0.68rem', color: 'rgba(245,237,232,0.38)' }}>
            {badge}
          </span>
        )}
      </div>
      {children}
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

  // Shared input style
  const inputStyle = {
    background: 'rgba(255,248,244,0.06)',
    border: '1px solid rgba(255,248,244,0.14)',
    borderRadius: 'var(--radius)',
    color: '#F5EDE8',
    padding: '0.5rem 0.75rem',
    width: '100%',
    fontSize: '0.875rem',
  }

  return (
    <div className="view animate-fade-in">

      {/* Hero Section */}
      <div className="hero-glass p-6 mb-6">
        <div className="orb-coral" style={{ position: 'absolute', width: '18rem', height: '18rem', top: '-5rem', right: '-4rem', opacity: 0.45 }} />
        <div className="orb-amber" style={{ position: 'absolute', width: '13rem', height: '13rem', bottom: '-4.5rem', left: '2rem', opacity: 0.35 }} />
        <div style={{ position: 'relative', zIndex: 10, display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="glass-coral" style={{ width: 44, height: 44, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem' }}>📊</div>
          <div>
            <h1 className="gradient-text" style={{ fontSize: '1.875rem', fontWeight: 700, margin: 0 }}>Contract Estimator</h1>
            <p style={{ color: 'rgba(245,237,232,0.62)', fontSize: '0.875rem', marginTop: '0.125rem' }}>FTE and cost estimation for cloud operations</p>
          </div>
        </div>
      </div>

      <div className="estimator-layout">

        {/* LEFT PANEL */}
        <div className="estimator-panel">

          {/* Step 1 — Account Profile */}
          <StepCard step="1" title="Account Profile">
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'rgba(245,237,232,0.62)', display: 'block', marginBottom: '0.35rem' }}>Account Name</label>
              <input style={inputStyle} value={accountName}
                onChange={(e) => { setAccountName(e.target.value); dirty() }}
                placeholder="e.g. Contoso Ltd" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'rgba(245,237,232,0.62)', display: 'block', marginBottom: '0.35rem' }}>Primary Cloud</label>
              <select style={inputStyle} value={primaryCloud}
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
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: cloud === 'AWS' ? '#f97316' : '#5b8fe0', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.4rem' }}>
                    {cloud}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px', gap: '0.3rem 0.5rem', alignItems: 'center' }}>
                    {CLOUD_RESOURCES.filter((r) => r.cloud === cloud).map((r) => (
                      <React.Fragment key={r.id}>
                        <label style={{ fontSize: '0.8rem', color: 'rgba(245,237,232,0.62)', lineHeight: 1.2 }}>{r.label}</label>
                        <input className="num-input" type="number" min="0"
                          style={{ width: '100%', background: 'rgba(255,248,244,0.06)', border: '1px solid rgba(255,248,244,0.12)', borderRadius: 'var(--radius)', color: '#F5EDE8', padding: '0.3rem 0.5rem' }}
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

          {/* Step 3 — Scope Selection */}
          <StepCard step="3" title="Scope Selection"
            badge={`${selectedActivities.size} / ${activities.length} activities`}
          >
            {/* Quick actions */}
            <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
              <button
                style={{ background: 'rgba(224,112,85,0.14)', border: '1px solid rgba(224,112,85,0.25)', color: '#F08872', borderRadius: 'var(--radius)', padding: '0.25rem 0.6rem', fontSize: '0.73rem', cursor: 'pointer', fontWeight: 500 }}
                onClick={selectAll}
              >Select All</button>
              <button
                style={{ background: 'rgba(255,248,244,0.06)', border: '1px solid rgba(255,248,244,0.10)', color: 'rgba(245,237,232,0.62)', borderRadius: 'var(--radius)', padding: '0.25rem 0.6rem', fontSize: '0.73rem', cursor: 'pointer' }}
                onClick={clearAll}
              >Clear All</button>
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
                  <label style={{ fontSize: '0.78rem', color: 'rgba(245,237,232,0.62)', lineHeight: 1.2 }}>{t}</label>
                  <input className="num-input" type="number" min="0"
                    style={{ width: '100%', background: 'rgba(255,248,244,0.06)', border: '1px solid rgba(255,248,244,0.12)', borderRadius: 'var(--radius)', color: '#F5EDE8', padding: '0.3rem 0.5rem' }}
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
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'rgba(245,237,232,0.62)' }}>Automation offset</label>
                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#E07055' }}>
                  {automationPct}%
                </span>
              </div>
              <input type="range" min="0" max="100" value={automationPct}
                onChange={(e) => { setAutomationPct(parseInt(e.target.value)); dirty() }}
                style={{ width: '100%', accentColor: '#E07055', cursor: 'pointer' }} />
              <p style={{ fontSize: '0.72rem', color: 'rgba(245,237,232,0.38)', marginTop: '0.35rem' }}>
                Reduces activity &amp; cloud FTE by this percentage, reflecting automation already in place.
              </p>
            </div>
          </StepCard>

          {/* CALCULATE BUTTON */}
          <div style={{ position: 'sticky', bottom: '0.5rem', paddingTop: '0.5rem' }}>
            <button
              style={{
                width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center',
                background: 'var(--coral-dim)', border: '1px solid rgba(224,112,85,0.30)',
                color: 'var(--coral-light)', borderRadius: 'var(--radius)',
                padding: '0.75rem 1rem', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer',
              }}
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
              <div style={{ marginTop: '0.35rem', textAlign: 'center', fontSize: '0.7rem', color: 'rgba(200,137,60,0.9)', opacity: 0.9 }}>
                ⚠ Form changed — click Recalculate to update
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className="results-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.1rem' }}>
            <h2 style={{ fontSize: '1.05rem', color: '#F5EDE8' }}>Estimate Results</h2>
            <button
              style={{ background: 'rgba(255,248,244,0.06)', border: '1px solid rgba(255,248,244,0.10)', color: 'rgba(245,237,232,0.62)', borderRadius: 'var(--radius)', padding: '0.4rem 0.85rem', fontSize: '0.78rem', cursor: 'pointer' }}
              onClick={handleExport} disabled={!estimate || estimateLoading}>
              ↓ Export HTML
            </button>
          </div>

          {/* Empty state */}
          {!hasCalculated && !estimateLoading && (
            <div className="glass" style={{ borderRadius: 'var(--radius-lg)', textAlign: 'center', padding: '4rem 2rem' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '1rem', opacity: 0.4 }}>⚙️</div>
              <p style={{ fontSize: '0.88rem', marginBottom: '0.3rem', color: 'rgba(245,237,232,0.62)' }}>Configure the form on the left,</p>
              <p style={{ fontSize: '0.88rem', color: 'rgba(245,237,232,0.62)' }}>then click <strong style={{ color: '#F08872' }}>Calculate Estimate</strong>.</p>
            </div>
          )}

          {/* Spinner */}
          {estimateLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4rem', gap: '1rem', color: 'rgba(245,237,232,0.62)' }}>
              <div style={{ width: '28px', height: '28px', border: '3px solid rgba(255,248,244,0.12)', borderTop: '3px solid #E07055', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
              <span style={{ fontSize: '0.85rem' }}>Calculating FTE estimate…</span>
            </div>
          )}

          {/* Stale warning */}
          {estimate && isDirty && !estimateLoading && (
            <div style={{ background: 'rgba(200,137,60,0.08)', border: '1px solid rgba(200,137,60,0.25)', borderRadius: 'var(--radius)', padding: '0.5rem 0.85rem', marginBottom: '1rem', fontSize: '0.78rem', color: 'rgba(220,165,99,0.9)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              ⚠ Form changed — click <strong>Recalculate</strong> to update.
            </div>
          )}

          {/* Results */}
          {estimate && !estimateLoading && (
            <div className="animate-fade-in">

              {/* Hero FTE card */}
              <div className="glass" style={{ marginBottom: '1rem', borderRadius: 'var(--radius-lg)', padding: '1.25rem', position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #E07055, #C8893C)', borderRadius: '12px 12px 0 0' }} />
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(245,237,232,0.38)', marginBottom: '0.35rem' }}>
                      Estimated FTE Required
                    </div>
                    <div className="gradient-text" style={{ fontSize: '3rem', fontWeight: 700, lineHeight: 1 }}>
                      {typeof estimate.total_fte === 'number' ? estimate.total_fte.toFixed(1) : '—'}
                    </div>
                    {estimate.confidence_low != null && (
                      <div style={{ fontSize: '0.78rem', color: 'rgba(245,237,232,0.50)', marginTop: '0.3rem' }}>
                        Range: {estimate.confidence_low.toFixed(1)} – {estimate.confidence_high.toFixed(1)} FTE
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', paddingBottom: '0.2rem' }}>
                    {accountName && (
                      <div style={{ fontSize: '1rem', fontWeight: 700, color: '#F5EDE8' }}>
                        {accountName}
                      </div>
                    )}
                    <div style={{ fontSize: '0.72rem', color: 'rgba(245,237,232,0.38)', marginTop: '0.15rem' }}>
                      {primaryCloud} · {selectedActivities.size} activities
                    </div>
                  </div>
                </div>
              </div>

              {/* Breakdown */}
              {estimate.breakdown && (
                <div className="glass" style={{ marginBottom: '1rem', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'rgba(245,237,232,0.38)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '1rem' }}>FTE Breakdown</div>
                  <div style={{ height: '180px', marginBottom: '1rem' }}>
                    <Bar
                      data={{
                        labels: ['FTE Components'],
                        datasets: [
                          { label: 'Activities',   data: [estimate.breakdown.activity_fte || 0],               backgroundColor: '#E07055', borderRadius: 4 },
                          { label: 'Cloud Estate', data: [estimate.breakdown.cloud_fte || 0],                  backgroundColor: '#C8893C', borderRadius: 4 },
                          { label: 'Tickets',      data: [estimate.breakdown.ticket_fte || 0],                 backgroundColor: '#5b8fe0', borderRadius: 4 },
                          { label: 'Overhead',     data: [estimate.breakdown.overhead_fte || 0],               backgroundColor: 'rgba(245,237,232,0.25)', borderRadius: 4 },
                          { label: '− Automation', data: [-(estimate.breakdown.automation_savings_fte || 0)],  backgroundColor: 'rgba(224,87,87,0.60)', borderRadius: 4 }
                        ]
                      }}
                      options={{
                        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
                        plugins: {
                          legend: { position: 'bottom', labels: { color: 'rgba(245,237,232,0.62)', font: { size: 10, family: 'Inter' }, boxWidth: 10, padding: 12 } },
                          tooltip: {
                            backgroundColor: 'rgba(14,12,11,0.90)', borderColor: 'rgba(255,248,244,0.12)', borderWidth: 1,
                            titleColor: '#F5EDE8', bodyColor: 'rgba(245,237,232,0.70)',
                            callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${Math.abs(ctx.raw).toFixed(2)} FTE` }
                          }
                        },
                        scales: {
                          x: { stacked: true, ticks: { color: 'rgba(245,237,232,0.55)', font: { family: 'Inter', size: 11 }, callback: (v) => Math.abs(v).toFixed(1) }, grid: { color: 'rgba(255,248,244,0.06)' } },
                          y: { stacked: true, ticks: { color: 'rgba(245,237,232,0.55)', font: { family: 'Inter', size: 11 } }, grid: { color: 'rgba(255,248,244,0.06)' } }
                        }
                      }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.25rem 1.5rem' }}>
                    {[
                      { label: 'Activities',    value: estimate.breakdown.activity_fte,             color: '#E07055'  },
                      { label: 'Cloud Estate',  value: estimate.breakdown.cloud_fte,                color: '#C8893C'  },
                      { label: 'Tickets',       value: estimate.breakdown.ticket_fte,               color: '#5b8fe0'  },
                      { label: 'Overhead',      value: estimate.breakdown.overhead_fte,             color: 'rgba(245,237,232,0.45)' },
                      { label: '− Automation',  value: -(estimate.breakdown.automation_savings_fte || 0), color: 'rgba(224,87,87,0.9)' }
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', padding: '0.2rem 0', borderBottom: '1px solid rgba(255,248,244,0.05)' }}>
                        <span style={{ color: 'rgba(245,237,232,0.62)' }}>{label}</span>
                        <span style={{ color, fontWeight: 600 }}>
                          {value != null ? (value >= 0 ? '+' : '') + Number(value).toFixed(2) : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Skill Mix */}
              {skillMixEntries.length > 0 && (
                <div className="glass" style={{ marginBottom: '1rem', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'rgba(245,237,232,0.38)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '1rem' }}>Recommended Skill Mix</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    <div style={{ width: '130px', height: '130px', flexShrink: 0 }}>
                      <Doughnut
                        data={{
                          labels: skillMixEntries.map(([k]) => SKILL_LEVEL_META[k]?.label || k.toUpperCase()),
                          datasets: [{
                            data: skillMixEntries.map(([, v]) => v),
                            backgroundColor: skillMixEntries.map(([k]) => SKILL_LEVEL_META[k]?.color || 'rgba(245,237,232,0.25)'),
                            borderWidth: 2, borderColor: 'rgba(14,12,11,0.80)'
                          }]
                        }}
                        options={{
                          responsive: true, maintainAspectRatio: false, cutout: '62%',
                          plugins: {
                            legend: { display: false },
                            tooltip: {
                              backgroundColor: 'rgba(14,12,11,0.90)', borderColor: 'rgba(255,248,244,0.12)', borderWidth: 1,
                              titleColor: '#F5EDE8', bodyColor: 'rgba(245,237,232,0.70)',
                              callbacks: { label: (ctx) => ` ${ctx.label}: ${Number(ctx.raw).toFixed(2)} FTE` }
                            }
                          }
                        }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      {skillMixEntries.map(([key, fte]) => {
                        const meta = SKILL_LEVEL_META[key] || { label: key.toUpperCase(), color: 'rgba(245,237,232,0.38)' }
                        const pct  = estimate.total_fte > 0 ? (fte / estimate.total_fte * 100).toFixed(0) : 0
                        return (
                          <div key={key} style={{ marginBottom: '0.55rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', marginBottom: '0.2rem' }}>
                              <span style={{ color: 'rgba(245,237,232,0.62)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: meta.color, flexShrink: 0 }} />
                                {meta.label}
                              </span>
                              <span style={{ color: '#F5EDE8', fontWeight: 600 }}>
                                {Number(fte).toFixed(2)} <span style={{ color: 'rgba(245,237,232,0.38)', fontSize: '0.7rem' }}>({pct}%)</span>
                              </span>
                            </div>
                            <div style={{ height: '4px', borderRadius: '2px', background: 'rgba(255,248,244,0.08)', overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: `${pct}%`, background: meta.color, borderRadius: '2px', transition: 'width 0.5s ease' }} />
                            </div>
                          </div>
                        )
                      })}
                      <div style={{ marginTop: '0.6rem', paddingTop: '0.4rem', borderTop: '1px solid rgba(255,248,244,0.08)', display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                        <span style={{ fontWeight: 700, color: '#F5EDE8' }}>Total</span>
                        <span style={{ fontWeight: 700, color: '#E07055' }}>
                          {estimate.total_fte?.toFixed(2)} FTE
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Applicable Automations */}
              {applicableAutomations.length > 0 && (
                <div className="glass" style={{ marginBottom: '1rem', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'rgba(245,237,232,0.38)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.75rem' }}>
                    Applicable Live Automations ({applicableAutomations.length})
                  </div>
                  {applicableAutomations.map((auto) => (
                    <div key={auto.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.35rem 0.6rem', background: 'rgba(255,248,244,0.04)', borderRadius: 'var(--radius)', marginBottom: '0.3rem', border: '1px solid rgba(255,248,244,0.06)' }}>
                      <span style={{ fontSize: '0.8rem', color: '#F5EDE8' }}>{auto.name}</span>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        {auto.automation_type && <span className="badge" style={{ fontSize: '0.66rem' }}>{auto.automation_type}</span>}
                        {auto.roi?.hours_saved_monthly > 0 && (
                          <span style={{ fontSize: '0.7rem', color: '#DCA563', fontWeight: 600 }}>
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
                <div className="glass" style={{ borderRadius: 'var(--radius-lg)', padding: '1rem 1.25rem' }}>
                  <button
                    onClick={() => setAssumptionsOpen((v) => !v)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(245,237,232,0.62)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: 0, width: '100%' }}
                  >
                    <span style={{ transition: 'transform 0.2s', transform: assumptionsOpen ? 'rotate(90deg)' : 'rotate(0deg)', fontSize: '0.6rem' }}>▶</span>
                    Assumptions &amp; Notes ({estimate.assumptions.length})
                  </button>
                  {assumptionsOpen && (
                    <ul style={{ marginTop: '0.75rem', paddingLeft: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      {estimate.assumptions.map((a, i) => (
                        <li key={i} style={{ fontSize: '0.76rem', color: 'rgba(245,237,232,0.62)' }}>{a}</li>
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
