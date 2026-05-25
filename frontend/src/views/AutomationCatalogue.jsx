import React, { useEffect, useState, useMemo, useCallback } from 'react'
import {
  getAutomations,
  createAutomation,
  updateAutomation,
  updateAutomationROI,
  linkAutomationActivity,
  unlinkAutomationActivity,
  getActivities
} from '../api/client.js'
import useStore from '../store/useStore.js'
import KpiCard from '../components/KpiCard.jsx'
import Modal from '../components/Modal.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

const STATUS_BADGE = {
  Live:      'badge badge-live',
  'In Build': 'badge badge-build',
  Planned:   'badge badge-planned',
  Retired:   'badge badge-retired'
}

const TYPE_BADGE = {
  AI:          'badge badge-ai',
  Infracode:   'badge badge-infracode',
  ClientMade:  'badge badge-clientmade'
}

const TYPE_BORDER = {
  AI:          'var(--purple)',
  Infracode:   'var(--teal)',
  ClientMade:  'var(--green)'
}

const EMPTY_FORM = {
  name: '',
  domain: '',
  tool_tech: '',
  origin: '',
  status: 'Planned',
  automation_type: 'Infracode',
  description: '',
  hours_saved_monthly: '',
  cost_saved_monthly_usd: '',
  error_reduction_pct: 0,
  quality_improvement: '',
  roi_notes: ''
}

export default function AutomationCatalogue() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [automations, setAutomations] = useState([])
  const [allActivities, setAllActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Filters
  const [filterType, setFilterType]     = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [searchText, setSearchText]     = useState('')

  // Modal state
  const [modalOpen, setModalOpen]   = useState(false)
  const [editTarget, setEditTarget] = useState(null) // null = new, object = existing
  const [form, setForm]             = useState(EMPTY_FORM)
  const [linkedIds, setLinkedIds]   = useState([])    // activity ids currently linked
  const [origLinkedIds, setOrigLinkedIds] = useState([]) // to diff on save
  const [activitySearch, setActivitySearch] = useState('')
  const [saving, setSaving]         = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [autoRes, actRes] = await Promise.all([getAutomations(), getActivities()])
      setAutomations(autoRes.data || [])
      setAllActivities(actRes.data || [])
    } catch (err) {
      setError(err.message)
      showToast(`Failed to load automations: ${err.message}`, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // KPIs
  const kpis = useMemo(() => {
    const live = automations.filter((a) => a.status === 'Live').length
    const totalHrs = automations.reduce((sum, a) => sum + (a.roi?.hours_saved_monthly || 0), 0)
    const totalFte = automations.reduce((sum, a) => sum + (a.roi?.fte_equivalent_saved || 0), 0)
    const domains = new Set(automations.map((a) => a.domain).filter(Boolean))
    return { live, totalHrs, totalFte, domains: domains.size }
  }, [automations])

  const filtered = useMemo(() => {
    return automations.filter((a) => {
      if (filterType && a.automation_type !== filterType) return false
      if (filterStatus && a.status !== filterStatus) return false
      if (searchText) {
        const q = searchText.toLowerCase()
        if (
          !a.name?.toLowerCase().includes(q) &&
          !a.domain?.toLowerCase().includes(q)
        ) return false
      }
      return true
    })
  }, [automations, filterType, filterStatus, searchText])

  const openNew = () => {
    setEditTarget(null)
    setForm(EMPTY_FORM)
    setLinkedIds([])
    setOrigLinkedIds([])
    setActivitySearch('')
    setModalOpen(true)
  }

  const openEdit = (auto) => {
    setEditTarget(auto)
    setForm({
      name:                  auto.name || '',
      domain:                auto.domain || '',
      tool_tech:             auto.tool_tech || '',
      origin:                auto.origin || '',
      status:                auto.status || 'Planned',
      automation_type:       auto.automation_type || 'Infracode',
      description:           auto.description || '',
      hours_saved_monthly:   auto.roi?.hours_saved_monthly ?? '',
      cost_saved_monthly_usd: auto.roi?.cost_saved_monthly_usd ?? '',
      error_reduction_pct:   auto.roi?.error_reduction_pct ?? 0,
      quality_improvement:   auto.roi?.quality_improvement || '',
      roi_notes:             auto.roi?.notes || ''
    })
    const ids = (auto.linked_activities || []).map((la) => la.activity_id || la.id)
    setLinkedIds(ids)
    setOrigLinkedIds(ids)
    setActivitySearch('')
    setModalOpen(true)
  }

  const handleFormChange = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }))
  }

  const toggleActivity = (actId) => {
    setLinkedIds((prev) =>
      prev.includes(actId) ? prev.filter((id) => id !== actId) : [...prev, actId]
    )
  }

  const handleSave = async () => {
    if (!form.name.trim()) { showToast('Name is required', 'warning'); return }
    setSaving(true)
    try {
      let autoId
      const coreData = {
        name:           form.name,
        domain:         form.domain,
        tool_tech:      form.tool_tech,
        origin:         form.origin,
        status:         form.status,
        automation_type: form.automation_type,
        description:    form.description
      }
      if (editTarget) {
        await updateAutomation(editTarget.id, coreData)
        autoId = editTarget.id
      } else {
        const res = await createAutomation(coreData)
        autoId = res.data.id
      }

      // ROI
      const roiData = {
        hours_saved_monthly:    parseFloat(form.hours_saved_monthly) || 0,
        cost_saved_monthly_usd: parseFloat(form.cost_saved_monthly_usd) || null,
        error_reduction_pct:    parseInt(form.error_reduction_pct) || 0,
        quality_improvement:    form.quality_improvement,
        notes:                  form.roi_notes
      }
      if (roiData.hours_saved_monthly > 0 || roiData.error_reduction_pct > 0) {
        await updateAutomationROI(autoId, roiData)
      }

      // Activity links diff
      const toLink   = linkedIds.filter((id) => !origLinkedIds.includes(id))
      const toUnlink = origLinkedIds.filter((id) => !linkedIds.includes(id))
      await Promise.all([
        ...toLink.map((id) => linkAutomationActivity(autoId, id)),
        ...toUnlink.map((id) => unlinkAutomationActivity(autoId, id))
      ])

      showToast(editTarget ? 'Automation updated' : 'Automation created', 'success')
      setModalOpen(false)
      load()
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  // Activity list for linker — grouped by category
  const activityGroups = useMemo(() => {
    const q = activitySearch.toLowerCase()
    const filtered = allActivities.filter((a) =>
      !q ||
      a.name?.toLowerCase().includes(q) ||
      a.category?.toLowerCase().includes(q)
    )
    const groups = {}
    filtered.forEach((a) => {
      const cat = a.category || 'Uncategorised'
      if (!groups[cat]) groups[cat] = []
      groups[cat].push(a)
    })
    return groups
  }, [allActivities, activitySearch])

  if (loading) return <LoadingSpinner message="Loading automations…" />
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
            <h1>Automation Catalogue</h1>
            <p>Track and manage all CIS automations across accounts</p>
          </div>
          {editMode && (
            <button className="btn btn-teal" onClick={openNew}>
              ＋ Add Automation
            </button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="kpi-grid" style={{ marginBottom: '1.5rem' }}>
        <KpiCard label="Live Automations" value={kpis.live} accentColor="var(--green)" />
        <KpiCard label="Hours Saved / Month" value={kpis.totalHrs.toFixed(0)} subValue="across all automations" accentColor="var(--teal)" />
        <KpiCard label="FTE Equivalent Saved" value={kpis.totalFte.toFixed(2)} accentColor="var(--purple)" />
        <KpiCard label="Domains Covered" value={kpis.domains} accentColor="var(--amber)" />
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <input
          className="search-input"
          type="text"
          placeholder="Search name or domain…"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <select className="filter-select" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="">All Types</option>
          <option value="AI">AI</option>
          <option value="Infracode">Infracode</option>
          <option value="ClientMade">ClientMade</option>
        </select>
        <select className="filter-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="Live">Live</option>
          <option value="In Build">In Build</option>
          <option value="Planned">Planned</option>
          <option value="Retired">Retired</option>
        </select>
        <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
          {filtered.length} of {automations.length}
        </span>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="error-state" style={{ minHeight: '160px' }}>
          <p>No automations match the current filters.</p>
        </div>
      ) : (
        <div className="automation-grid">
          {filtered.map((auto) => (
            <AutomationCard
              key={auto.id}
              auto={auto}
              editMode={editMode}
              onEdit={() => openEdit(auto)}
            />
          ))}
        </div>
      )}

      {/* Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editTarget ? `Edit: ${editTarget.name}` : 'New Automation'}
        width="680px"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn-teal" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save Automation'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
          {/* Core fields */}
          <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Name *</label>
              <input className="form-input" value={form.name} onChange={(e) => handleFormChange('name', e.target.value)} placeholder="Automation name" />
            </div>
            <div className="form-group">
              <label className="form-label">Domain</label>
              <input className="form-input" value={form.domain} onChange={(e) => handleFormChange('domain', e.target.value)} placeholder="e.g. Patching" />
            </div>
          </div>
          <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Tool / Tech</label>
              <input className="form-input" value={form.tool_tech} onChange={(e) => handleFormChange('tool_tech', e.target.value)} placeholder="e.g. Tanium, Terraform" />
            </div>
            <div className="form-group">
              <label className="form-label">Origin</label>
              <input className="form-input" value={form.origin} onChange={(e) => handleFormChange('origin', e.target.value)} placeholder="e.g. Compass" />
            </div>
          </div>
          <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select className="form-select" value={form.status} onChange={(e) => handleFormChange('status', e.target.value)}>
                <option>Live</option>
                <option>In Build</option>
                <option>Planned</option>
                <option>Retired</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Automation Type</label>
              <select className="form-select" value={form.automation_type} onChange={(e) => handleFormChange('automation_type', e.target.value)}>
                <option value="AI">AI</option>
                <option value="Infracode">Infracode</option>
                <option value="ClientMade">ClientMade</option>
              </select>
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label className="form-label">Description</label>
            <textarea className="form-textarea" value={form.description} onChange={(e) => handleFormChange('description', e.target.value)} placeholder="What does this automation do?" rows={3} />
          </div>

          <div className="divider" />

          {/* Activity Linker */}
          <div style={{ marginBottom: '1rem' }}>
            <div className="section-header">
              <span className="section-title">Linked Activities</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{linkedIds.length} selected</span>
            </div>
            <input
              className="search-input"
              style={{ width: '100%', marginBottom: '0.5rem' }}
              type="text"
              placeholder="Search activities…"
              value={activitySearch}
              onChange={(e) => setActivitySearch(e.target.value)}
            />
            <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface2)' }}>
              {Object.entries(activityGroups).map(([cat, acts]) => (
                <div key={cat}>
                  <div style={{ padding: '0.35rem 0.75rem', fontSize: '0.7rem', fontWeight: 700, color: 'var(--txt-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', background: 'var(--surface3)', borderBottom: '1px solid var(--border-soft)' }}>
                    {cat}
                  </div>
                  {acts.map((act) => (
                    <label key={act.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem 0.75rem', cursor: 'pointer', borderBottom: '1px solid var(--border-soft)' }}>
                      <input
                        type="checkbox"
                        checked={linkedIds.includes(act.id)}
                        onChange={() => toggleActivity(act.id)}
                        style={{ accentColor: 'var(--teal)' }}
                      />
                      <span style={{ fontSize: '0.82rem', color: 'var(--txt)' }}>
                        {act.name}
                        {act.complexity && (
                          <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: 'var(--txt-muted)' }}>[{act.complexity}]</span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              ))}
              {Object.keys(activityGroups).length === 0 && (
                <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--txt-muted)', fontSize: '0.82rem' }}>No activities found</div>
              )}
            </div>
          </div>

          <div className="divider" />

          {/* ROI */}
          <div>
            <div className="section-title" style={{ marginBottom: '0.75rem' }}>ROI</div>
            <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
              <div className="form-group">
                <label className="form-label">Hours Saved / Month</label>
                <input className="form-input" type="number" min="0" value={form.hours_saved_monthly} onChange={(e) => handleFormChange('hours_saved_monthly', e.target.value)} placeholder="0" />
              </div>
              <div className="form-group">
                <label className="form-label">Cost Saved / Month (USD)</label>
                <input className="form-input" type="number" min="0" value={form.cost_saved_monthly_usd} onChange={(e) => handleFormChange('cost_saved_monthly_usd', e.target.value)} placeholder="Optional" />
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label className="form-label">Error Reduction: {form.error_reduction_pct}%</label>
              <input type="range" min="0" max="100" value={form.error_reduction_pct} onChange={(e) => handleFormChange('error_reduction_pct', e.target.value)} style={{ width: '100%', accentColor: 'var(--teal)' }} />
            </div>
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label className="form-label">Quality Improvement</label>
              <textarea className="form-textarea" value={form.quality_improvement} onChange={(e) => handleFormChange('quality_improvement', e.target.value)} placeholder="e.g. Reduced patch failures by 40%" rows={2} />
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <textarea className="form-textarea" value={form.roi_notes} onChange={(e) => handleFormChange('roi_notes', e.target.value)} rows={2} />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function AutomationCard({ auto, editMode, onEdit }) {
  const borderColor = TYPE_BORDER[auto.automation_type] || 'var(--border)'
  const linked = auto.linked_activities || []
  const roi = auto.roi || {}

  return (
    <div
      className="automation-card"
      style={{ borderLeftColor: borderColor }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {auto.automation_type && (
            <span className={TYPE_BADGE[auto.automation_type] || 'badge'}>{auto.automation_type}</span>
          )}
          {auto.status && (
            <span className={STATUS_BADGE[auto.status] || 'badge'}>{auto.status}</span>
          )}
        </div>
        {editMode && (
          <button className="btn btn-ghost" style={{ padding: '0.2rem 0.6rem', fontSize: '0.78rem' }} onClick={onEdit}>
            ✎ Edit
          </button>
        )}
      </div>

      {/* Name */}
      <h3 style={{ fontSize: '0.98rem', fontWeight: 700, marginBottom: '0.3rem', color: 'var(--txt)' }}>
        {auto.name}
      </h3>

      {/* Meta */}
      <div style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', marginBottom: '0.2rem' }}>
        {auto.domain && <span>Domain: {auto.domain}</span>}
        {auto.domain && auto.tool_tech && <span style={{ margin: '0 0.4rem', color: 'var(--txt-faint)' }}>·</span>}
        {auto.tool_tech && <span>Tool: {auto.tool_tech}</span>}
      </div>
      {auto.origin && (
        <div style={{ fontSize: '0.75rem', color: 'var(--txt-faint)', marginBottom: '0.75rem' }}>
          Origin: {auto.origin}
        </div>
      )}

      {/* Linked activities */}
      {linked.length > 0 && (
        <>
          <div className="divider" style={{ margin: '0.6rem 0' }} />
          <div style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', marginBottom: '0.4rem', fontWeight: 600 }}>
            Linked Activities ({linked.length}):
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            {linked.slice(0, 4).map((la, i) => (
              <li key={i} style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ color: 'var(--teal)', fontSize: '0.7rem' }}>•</span>
                {la.name || la.activity_id}
                {la.complexity && <span style={{ color: 'var(--txt-faint)', fontSize: '0.7rem' }}>[{la.complexity}]</span>}
              </li>
            ))}
            {linked.length > 4 && (
              <li style={{ fontSize: '0.72rem', color: 'var(--txt-faint)' }}>…and {linked.length - 4} more</li>
            )}
          </ul>
        </>
      )}

      {/* ROI */}
      {(roi.hours_saved_monthly || roi.error_reduction_pct || roi.quality_improvement) && (
        <>
          <div className="divider" style={{ margin: '0.6rem 0' }} />
          <div style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'baseline' }}>
            {roi.hours_saved_monthly > 0 && (
              <span style={{ fontWeight: 600, color: 'var(--teal)' }}>{roi.hours_saved_monthly} hrs/mo</span>
            )}
            {roi.fte_equivalent_saved > 0 && (
              <span>{roi.fte_equivalent_saved.toFixed(2)} FTE saved</span>
            )}
            {roi.error_reduction_pct > 0 && (
              <span>Error reduction: {roi.error_reduction_pct}%</span>
            )}
          </div>
          {roi.quality_improvement && (
            <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: 'var(--txt-faint)', fontStyle: 'italic' }}>
              "{roi.quality_improvement}"
            </div>
          )}
        </>
      )}
    </div>
  )
}
