import React, { useEffect, useState, useMemo, useCallback } from 'react'
import {
  getAutomations,
  createAutomation,
  updateAutomation,
  deleteAutomation,
  updateAutomationROI,
  linkAutomationActivity,
  unlinkAutomationActivity,
  linkAutomationAccount,
  unlinkAutomationAccount,
  getActivities,
  getAccounts
} from '../api/client.js'
import useStore from '../store/useStore.js'
import KpiCard from '../components/KpiCard.jsx'
import Modal from '../components/Modal.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

const STATUS_BADGE = {
  Live:       'badge badge-live',
  'In Build': 'badge badge-build',
  Planned:    'badge badge-planned',
  Retired:    'badge badge-retired'
}

const TYPE_BADGE = {
  AI:         'badge badge-ai',
  Infracode:  'badge badge-infracode',
  ClientMade: 'badge badge-clientmade',
  'Team Built': 'badge badge-teambuilt'
}

const TYPE_BORDER = {
  AI:         'var(--sienna)',
  Infracode:  'var(--coral)',
  ClientMade: 'var(--green)',
  'Team Built': 'var(--amber)'
}

const EMPTY_FORM = {
  name:                  '',
  domain:                '',
  tool_tech:             '',
  origin_account_id:     '',
  status:                'Planned',
  automation_type:       'Infracode',
  description:           '',
  hours_saved_monthly:   '',
  cost_saved_monthly_usd: '',
  error_reduction_pct:   0,
  quality_improvement:   '',
  roi_notes:             ''
}

export default function AutomationCatalogue() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [automations, setAutomations]     = useState([])
  const [allActivities, setAllActivities] = useState([])
  const [accounts, setAccounts]           = useState([])
  const [loading, setLoading]             = useState(true)
  const [error, setError]                 = useState(null)

  const [filterType, setFilterType]       = useState('')
  const [filterStatus, setFilterStatus]   = useState('')
  const [filterAccount, setFilterAccount] = useState('')
  const [searchText, setSearchText]       = useState('')

  const [modalOpen, setModalOpen]           = useState(false)
  const [editTarget, setEditTarget]         = useState(null)
  const [form, setForm]                     = useState(EMPTY_FORM)
  const [linkedIds, setLinkedIds]           = useState([])
  const [origLinkedIds, setOrigLinkedIds]   = useState([])
  const [applicableIds, setApplicableIds]   = useState([])
  const [origApplicableIds, setOrigApplicableIds] = useState([])
  const [activitySearch, setActivitySearch] = useState('')
  const [saving, setSaving]                 = useState(false)
  const [confirmDelete, setConfirmDelete]   = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [autoRes, actRes, accRes] = await Promise.all([
        getAutomations(),
        getActivities(),
        getAccounts()
      ])
      setAutomations(autoRes.data || [])
      setAllActivities(actRes.data || [])
      setAccounts(accRes.data || [])
    } catch (err) {
      setError(err.message)
      showToast(`Failed to load automations: ${err.message}`, 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const kpis = useMemo(() => {
    const live      = automations.filter((a) => a.status === 'Live').length
    const totalHrs  = automations.reduce((sum, a) => sum + (a.roi?.hours_saved_monthly || 0), 0)
    const totalFte  = automations.reduce((sum, a) => sum + (a.roi?.fte_equivalent_saved || 0), 0)
    const domains   = new Set(automations.map((a) => a.domain).filter(Boolean))
    return { live, totalHrs, totalFte, domains: domains.size }
  }, [automations])

  const filtered = useMemo(() => {
    return automations.filter((a) => {
      if (filterType && a.automation_type !== filterType) return false
      if (filterStatus && a.status !== filterStatus) return false
      if (filterAccount) {
        const accId = parseInt(filterAccount)
        const inOrigin = a.origin_account_id === accId
        const inApplicable = (a.applicable_account_ids || []).includes(accId)
        if (!inOrigin && !inApplicable) return false
      }
      if (searchText) {
        const q = searchText.toLowerCase()
        if (
          !a.name?.toLowerCase().includes(q) &&
          !a.domain?.toLowerCase().includes(q) &&
          !a.description?.toLowerCase().includes(q)
        ) return false
      }
      return true
    })
  }, [automations, filterType, filterStatus, filterAccount, searchText])

  const openNew = () => {
    setEditTarget(null)
    setForm(EMPTY_FORM)
    setLinkedIds([])
    setOrigLinkedIds([])
    setApplicableIds([])
    setOrigApplicableIds([])
    setActivitySearch('')
    setModalOpen(true)
  }

  const openEdit = (auto) => {
    setEditTarget(auto)
    setForm({
      name:                  auto.name || '',
      domain:                auto.domain || '',
      tool_tech:             auto.tool_tech || '',
      origin_account_id:     auto.origin_account_id ?? '',
      status:                auto.status || 'Planned',
      automation_type:       auto.automation_type || 'Infracode',
      description:           auto.description || '',
      hours_saved_monthly:   auto.roi?.hours_saved_monthly ?? '',
      cost_saved_monthly_usd: auto.roi?.cost_saved_monthly_usd ?? '',
      error_reduction_pct:   auto.roi?.error_reduction_pct ?? 0,
      quality_improvement:   auto.roi?.quality_improvement || '',
      roi_notes:             auto.roi?.notes || ''
    })
    const actIds = (auto.linked_activities || []).map((la) => la.id || la.activity_id)
    setLinkedIds(actIds)
    setOrigLinkedIds(actIds)
    const appIds = auto.applicable_account_ids || []
    setApplicableIds([...appIds])
    setOrigApplicableIds([...appIds])
    setActivitySearch('')
    setModalOpen(true)
  }

  const handleFormChange = (field, value) => setForm((f) => ({ ...f, [field]: value }))

  const toggleActivity = (actId) => {
    setLinkedIds((prev) => prev.includes(actId) ? prev.filter((id) => id !== actId) : [...prev, actId])
  }

  const toggleApplicable = (accId) => {
    setApplicableIds((prev) => prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId])
  }

  const handleSave = async () => {
    if (!form.name.trim()) { showToast('Name is required', 'warning'); return }
    setSaving(true)
    try {
      let autoId
      const coreData = {
        name:              form.name,
        domain:            form.domain || null,
        tool_tech:         form.tool_tech || null,
        origin_account_id: form.origin_account_id !== '' ? parseInt(form.origin_account_id) : null,
        status:            form.status,
        automation_type:   form.automation_type,
        description:       form.description || null
      }
      if (editTarget) {
        await updateAutomation(editTarget.id, coreData)
        autoId = editTarget.id
      } else {
        const res = await createAutomation(coreData)
        autoId = res.data.id
      }

      const roiData = {
        hours_saved_monthly:    parseFloat(form.hours_saved_monthly) || 0,
        cost_saved_monthly_usd: form.cost_saved_monthly_usd !== '' ? parseFloat(form.cost_saved_monthly_usd) : null,
        error_reduction_pct:    parseInt(form.error_reduction_pct) || 0,
        quality_improvement:    form.quality_improvement || null,
        notes:                  form.roi_notes || null
      }
      if (roiData.hours_saved_monthly > 0 || roiData.error_reduction_pct > 0) {
        await updateAutomationROI(autoId, roiData)
      }

      const toLink   = linkedIds.filter((id) => !origLinkedIds.includes(id))
      const toUnlink = origLinkedIds.filter((id) => !linkedIds.includes(id))
      await Promise.all([
        ...toLink.map((id) => linkAutomationActivity(autoId, id)),
        ...toUnlink.map((id) => unlinkAutomationActivity(autoId, id))
      ])

      const toLinkAcc   = applicableIds.filter((id) => !origApplicableIds.includes(id))
      const toUnlinkAcc = origApplicableIds.filter((id) => !applicableIds.includes(id))
      await Promise.all([
        ...toLinkAcc.map((id) => linkAutomationAccount(autoId, id)),
        ...toUnlinkAcc.map((id) => unlinkAutomationAccount(autoId, id))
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

  const handleDelete = async (auto) => {
    try {
      await deleteAutomation(auto.id)
      showToast('Automation deleted', 'success')
      setConfirmDelete(null)
      load()
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error')
    }
  }

  const activityGroups = useMemo(() => {
    const q = activitySearch.toLowerCase()
    const acts = allActivities.filter((a) =>
      !q || a.name?.toLowerCase().includes(q) || a.category_name?.toLowerCase().includes(q)
    )
    const groups = {}
    acts.forEach((a) => {
      const cat = a.category_name || 'Uncategorised'
      if (!groups[cat]) groups[cat] = []
      groups[cat].push(a)
    })
    return groups
  }, [allActivities, activitySearch])

  if (loading) return <LoadingSpinner message="Loading automations..." />
  if (error) return (
    <div className="view animate-fade-in">
      <div className="error-state">
        <span className="error-icon">&#9888;</span>
        <p>{error}</p>
        <button className="btn btn-teal" onClick={load}>Retry</button>
      </div>
    </div>
  )

  return (
    <div className="view animate-fade-in">
      <div className="hero-glass p-6 mb-2">
        <div className="orb-coral absolute w-72 h-72 -top-20 -right-12 opacity-50" />
        <div className="orb-amber absolute w-52 h-52 -bottom-16 left-8 opacity-40" />
        <div className="relative z-10 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl glass-coral flex items-center justify-center text-2xl">🤖</div>
            <div>
              <h1 className="gradient-text text-3xl font-bold leading-tight">Automation Catalogue</h1>
              <p style={{ color: 'var(--txt-muted)' }} className="text-sm mt-1">Track and manage all CIS automations across accounts</p>
            </div>
          </div>
          {editMode && (
            <button className="btn btn-teal" onClick={openNew}>+ Add Automation</button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.25rem' }}>
        <KpiCard label="Live Automations"     value={kpis.live}                accentColor="var(--green)"  />
        <KpiCard label="Hours Saved / Month"  value={kpis.totalHrs.toFixed(0)} subValue="across all automations" accentColor="var(--teal)" />
        <KpiCard label="FTE Equivalent Saved" value={kpis.totalFte.toFixed(2)} accentColor="var(--purple)" />
        <KpiCard label="Domains Covered"      value={kpis.domains}             accentColor="var(--amber)"  />
      </div>

      <div className="filter-bar">
        <input
          className="search-input" type="text"
          placeholder="Search name, domain or description..."
          value={searchText} onChange={(e) => setSearchText(e.target.value)}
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
        <select className="filter-select" value={filterAccount} onChange={(e) => setFilterAccount(e.target.value)}>
          <option value="">All Accounts</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>{acc.name}</option>
          ))}
        </select>
        <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
          {filtered.length} of {automations.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="error-state" style={{ minHeight: '160px' }}>
          <p>No automations match the current filters.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem', padding: '0' }}>
          {filtered.map((auto) => (
            <AutomationCard
              key={auto.id} auto={auto} editMode={editMode}
              onEdit={() => openEdit(auto)}
              onDelete={() => setConfirmDelete(auto)}
            />
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen} onClose={() => setModalOpen(false)}
        title={editTarget ? `Edit: ${editTarget.name}` : 'New Automation'}
        width="700px"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn-teal" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Automation'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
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
              <label className="form-label">Origin Account</label>
              <select className="form-select" value={form.origin_account_id} onChange={(e) => handleFormChange('origin_account_id', e.target.value)}>
                <option value="">--- None ---</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>{acc.name}</option>
                ))}
              </select>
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
                <option value="Team Built">Team Built</option>
              </select>
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label className="form-label">Description</label>
            <textarea className="form-textarea" value={form.description} onChange={(e) => handleFormChange('description', e.target.value)} placeholder="What does this automation do?" rows={3} />
          </div>

          <div className="divider" />

          <div style={{ marginBottom: '1rem' }}>
            <div className="section-header">
              <span className="section-title">Applicable Accounts</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{applicableIds.length} selected</span>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--txt-muted)', margin: '0 0 0.6rem' }}>
              Which accounts use or benefit from this automation?
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface2)' }}>
              {accounts.map((acc) => {
                const checked = applicableIds.includes(acc.id)
                return (
                  <label key={acc.id} style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                    padding: '0.3rem 0.7rem', borderRadius: '20px', cursor: 'pointer',
                    background: checked ? 'var(--coral-dim)' : 'var(--surface2)',
                    border: `1px solid ${checked ? 'var(--coral)' : 'var(--border)'}`,
                    fontSize: '0.8rem', color: checked ? 'var(--coral-light)' : 'var(--txt-muted)',
                    transition: 'all 0.15s'
                  }}>
                    <input type="checkbox" checked={checked} onChange={() => toggleApplicable(acc.id)}
                      style={{ accentColor: 'var(--coral)', width: '13px', height: '13px' }} />
                    {acc.name}
                  </label>
                )
              })}
              {accounts.length === 0 && (
                <span style={{ fontSize: '0.8rem', color: 'var(--txt-faint)' }}>No accounts loaded</span>
              )}
            </div>
          </div>

          <div className="divider" />

          <div style={{ marginBottom: '1rem' }}>
            <div className="section-header">
              <span className="section-title">Linked Activities</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{linkedIds.length} selected</span>
            </div>
            <input
              className="search-input" style={{ width: '100%', marginBottom: '0.5rem' }}
              type="text" placeholder="Search activities..."
              value={activitySearch} onChange={(e) => setActivitySearch(e.target.value)}
            />
            <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface2)' }}>
              {Object.entries(activityGroups).map(([cat, acts]) => (
                <div key={cat}>
                  <div style={{ padding: '0.35rem 0.75rem', fontSize: '0.7rem', fontWeight: 700, color: 'var(--txt-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', background: 'var(--surface3)', borderBottom: '1px solid var(--border-soft)' }}>
                    {cat}
                  </div>
                  {acts.map((act) => (
                    <label key={act.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem 0.75rem', cursor: 'pointer', borderBottom: '1px solid var(--border-soft)' }}>
                      <input type="checkbox" checked={linkedIds.includes(act.id)} onChange={() => toggleActivity(act.id)} style={{ accentColor: 'var(--coral)' }} />
                      <span style={{ fontSize: '0.82rem', color: 'var(--txt)' }}>
                        {act.name}
                        {act.complexity && <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: 'var(--txt-muted)' }}>[{act.complexity}]</span>}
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

      <Modal
        isOpen={!!confirmDelete} onClose={() => setConfirmDelete(null)}
        title="Delete Automation" width="420px"
        footer={
          <>
            <button className="btn" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button className="btn" style={{ background: '#ef4444', color: '#fff' }} onClick={() => handleDelete(confirmDelete)}>Delete</button>
          </>
        }
      >
        <p style={{ color: 'var(--txt-muted)', fontSize: '0.9rem' }}>
          Are you sure you want to delete <strong style={{ color: 'var(--txt)' }}>{confirmDelete?.name}</strong>? This cannot be undone.
        </p>
      </Modal>
    </div>
  )
}

function AutomationCard({ auto, editMode, onEdit, onDelete }) {
  const borderColor = TYPE_BORDER[auto.automation_type] || 'var(--border)'
  const linked      = auto.linked_activities || []
  const roi         = auto.roi || {}

  return (
    <div className="glass rounded-2xl" style={{
      padding: '1.5rem',
      borderLeft: `4px solid ${TYPE_BORDER[auto.automation_type] || 'var(--border)'}`,
      background: auto.automation_type === 'AI' ? 'linear-gradient(135deg, var(--sienna-dim), var(--coral-dim))' : 'var(--surface)',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--txt)', lineHeight: 1.3 }}>{auto.name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--txt-faint)', marginTop: '0.2rem' }}>
            {auto.domain || auto.tool_tech || ''}
          </div>
        </div>
        {auto.status && <span className={STATUS_BADGE[auto.status] || 'badge'}>{auto.status}</span>}
      </div>

      {/* Meta row */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem', alignItems: 'center' }}>
        {auto.automation_type && <span className={TYPE_BADGE[auto.automation_type] || 'badge'}>{auto.automation_type}</span>}
        {auto.tool_tech && (
          <span style={{ fontSize: '0.72rem', color: 'var(--txt-muted)', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 20, padding: '0.15rem 0.55rem' }}>
            {auto.tool_tech}
          </span>
        )}
        {auto.origin_account_name && (
          <span style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>📍 {auto.origin_account_name}</span>
        )}
      </div>

      {/* Description */}
      {auto.description && (
        <p style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', marginBottom: '0.75rem', lineHeight: 1.5 }}>
          {auto.description}
        </p>
      )}

      {/* Applicable accounts */}
      {(auto.applicable_account_names || []).length > 0 && (
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
          {auto.applicable_account_names.map((name) => (
            <span key={name} style={{
              fontSize: '0.7rem', padding: '0.15rem 0.55rem', borderRadius: '20px',
              background: 'var(--coral-dim)', color: 'var(--coral-light)',
              border: '1px solid rgba(224,112,85,0.30)', fontWeight: 500
            }}>
              {name}
            </span>
          ))}
        </div>
      )}

      {/* Linked activities */}
      {linked.length > 0 && (
        <div style={{ fontSize: '0.75rem', color: 'var(--txt-muted)', marginBottom: '0.5rem' }}>
          <span style={{ fontWeight: 600 }}>Linked Activities:</span>{' '}
          {linked.slice(0, 3).map((la, i) => (
            <span key={i}>
              {i > 0 && <span style={{ color: 'var(--txt-faint)' }}>, </span>}
              {la.name || `Activity #${la.id}`}
            </span>
          ))}
          {linked.length > 3 && <span style={{ color: 'var(--txt-faint)' }}> +{linked.length - 3} more</span>}
        </div>
      )}

      {/* ROI */}
      {(roi.hours_saved_monthly > 0 || roi.cost_saved_monthly_usd || roi.error_reduction_pct > 0) && (
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-soft)' }}>
          {roi.hours_saved_monthly > 0 && (
            <div style={{ fontSize: '0.75rem' }}>
              <span style={{ color: 'var(--txt-faint)' }}>Saves </span>
              <span style={{ fontWeight: 600, color: 'var(--green)' }}>{roi.hours_saved_monthly}h/mo</span>
            </div>
          )}
          {roi.fte_equivalent_saved > 0 && (
            <div style={{ fontSize: '0.75rem' }}>
              <span style={{ fontWeight: 600, color: 'var(--coral)' }}>{roi.fte_equivalent_saved.toFixed(2)} FTE</span>
            </div>
          )}
          {roi.cost_saved_monthly_usd > 0 && (
            <div style={{ fontSize: '0.75rem' }}>
              <span style={{ fontWeight: 600, color: 'var(--coral)' }}>${Number(roi.cost_saved_monthly_usd).toLocaleString()}/mo</span>
            </div>
          )}
          {roi.error_reduction_pct > 0 && (
            <div style={{ fontSize: '0.75rem', color: 'var(--txt-muted)' }}>
              Error &#8595; {roi.error_reduction_pct}%
            </div>
          )}
        </div>
      )}

      {/* Edit actions */}
      {editMode && (
        <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-soft)' }}>
          <button className="btn btn-ghost btn-sm" style={{ fontSize: '0.78rem', padding: '0.2rem 0.6rem' }} onClick={onEdit}>&#9998; Edit</button>
          <button className="btn btn-sm" style={{ background: 'var(--red-dim, rgba(239,68,68,0.12))', color: '#ef4444', fontSize: '0.78rem', padding: '0.2rem 0.6rem' }} onClick={onDelete}>&#128465; Delete</button>
        </div>
      )}
    </div>
  )
}
