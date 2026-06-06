import React, { useEffect, useState, useMemo } from 'react'
import { getResources, getAccounts, createResource, updateResource, deleteResource } from '../api/client.js'
import useStore from '../store/useStore.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import Modal from '../components/Modal.jsx'
import { useToast } from '../components/Toast.jsx'

const BAND_OPTIONS  = ['Associate', 'Consultant', 'Senior Consultant', 'Manager', 'Senior Manager', 'Director', 'VP']
const TRACK_OPTIONS = ['Technical', 'Management', 'Hybrid']

const EMPTY_FORM = { name: '', band: '', allocation_fte: 1, primary_skill: '', track: '', account_id: '' }

export default function TeamCapacity() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [resources,  setResources]  = useState([])
  const [accounts,   setAccounts]   = useState([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState(null)
  const [selectedAcc, setSelectedAcc] = useState('')

  const [modalOpen,  setModalOpen]  = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [saving,     setSaving]     = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [resRes, accRes] = await Promise.all([getResources(), getAccounts()])
      setResources(resRes.data || [])
      setAccounts(accRes.data || [])
    } catch (err) {
      setError(err.message)
      showToast(`Failed to load team data: ${err.message}`, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    if (!selectedAcc) return resources
    return resources.filter((r) => r.account_id === selectedAcc)
  }, [resources, selectedAcc])

  const totalFTE = filtered.reduce((s, r) => s + (r.allocation_fte || 0), 0)

  const openAdd = () => {
    setEditTarget(null)
    setForm({ ...EMPTY_FORM, account_id: selectedAcc || '' })
    setModalOpen(true)
  }

  const openEdit = (resource) => {
    setEditTarget(resource)
    setForm({
      name:          resource.name || '',
      band:          resource.band || '',
      allocation_fte: resource.allocation_fte || 1,
      primary_skill: resource.primary_skill || '',
      track:         resource.track || '',
      account_id:    resource.account_id || ''
    })
    setModalOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) { showToast('Name is required', 'warning'); return }
    setSaving(true)
    try {
      if (editTarget) {
        const res = await updateResource(editTarget.id, form)
        setResources((prev) => prev.map((r) => r.id === editTarget.id ? { ...r, ...res.data } : r))
        showToast('Resource updated', 'success')
      } else {
        const res = await createResource(form)
        setResources((prev) => [...prev, res.data])
        showToast('Resource added', 'success')
      }
      setModalOpen(false)
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this resource?')) return
    try {
      await deleteResource(id)
      setResources((prev) => prev.filter((r) => r.id !== id))
      showToast('Resource removed', 'success')
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error')
    }
  }

  const field = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  return (
    <div className="view animate-fade-in">
      <div className="hero-glass p-6 mb-2">
        <div className="orb-coral absolute w-72 h-72 -top-20 -right-12 opacity-50" />
        <div className="orb-amber absolute w-52 h-52 -bottom-16 left-8 opacity-40" />
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl glass-coral flex items-center justify-center text-2xl">👥</div>
          <div>
            <h1 className="gradient-text text-3xl font-bold leading-tight">Team &amp; Capacity</h1>
            <p style={{ color: 'var(--txt-muted)' }} className="text-sm mt-1">Resource allocation and FTE breakdown across accounts</p>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner message="Loading team data…" />
      ) : error ? (
        <div className="error-state">
          <span className="error-icon">⚠</span>
          <p>{error}</p>
          <button className="btn btn-teal" onClick={load}>Retry</button>
        </div>
      ) : (
        <>
          {/* Account Selector + Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <div className="chip-row" style={{ margin: 0, flex: 1 }}>
              <span
                className={`chip ${!selectedAcc ? 'active' : ''}`}
                onClick={() => setSelectedAcc('')}
              >
                All Accounts
              </span>
              {accounts.map((acc) => (
                <span
                  key={acc.id}
                  className={`chip ${selectedAcc === acc.id ? 'active' : ''}`}
                  onClick={() => setSelectedAcc(acc.id === selectedAcc ? '' : acc.id)}
                >
                  {acc.name}
                </span>
              ))}
            </div>
            {editMode && (
              <button className="btn btn-teal" onClick={openAdd}>+ Add Resource</button>
            )}
          </div>

          {/* Summary KPI */}
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <div className="card-sm" style={{ minWidth: '140px' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--txt-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>
                Total FTE
              </div>
              <div style={{ fontSize: '1.6rem', fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--coral)' }}>
                {totalFTE.toFixed(1)}
              </div>
            </div>
            <div className="card-sm" style={{ minWidth: '140px' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--txt-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>
                Headcount
              </div>
              <div style={{ fontSize: '1.6rem', fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--txt)' }}>
                {filtered.length}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Band</th>
                  <th style={{ textAlign: 'right' }}>FTE</th>
                  <th>Primary Skill</th>
                  <th>Track</th>
                  <th>Account</th>
                  {editMode && <th style={{ width: '80px' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={editMode ? 7 : 6} className="table-empty">
                      No resources found for this selection
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const acc = accounts.find((a) => a.id === r.account_id)
                    return (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 500 }}>{r.name}</td>
                        <td>
                          <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{r.band || '—'}</span>
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                          {r.allocation_fte?.toFixed(1) ?? '—'}
                        </td>
                        <td style={{ color: 'var(--txt-muted)', fontSize: '0.82rem' }}>{r.primary_skill || '—'}</td>
                        <td>
                          {r.track && (
                            <span style={{
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              color: r.track === 'Technical' ? 'var(--coral)' : r.track === 'Management' ? 'var(--amber)' : 'var(--sienna-light)',
                              background: r.track === 'Technical' ? 'var(--coral-dim)' : r.track === 'Management' ? 'var(--amber-dim)' : 'var(--sienna-dim)',
                              padding: '0.15rem 0.5rem',
                              borderRadius: '20px'
                            }}>
                              {r.track}
                            </span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{acc?.name || '—'}</td>
                        {editMode && (
                          <td>
                            <div style={{ display: 'flex', gap: '0.3rem' }}>
                              <button className="btn btn-ghost" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => openEdit(r)}>✏️</button>
                              <button className="btn btn-danger" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleDelete(r.id)}>🗑</button>
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Add/Edit Modal */}
          <Modal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            title={editTarget ? 'Edit Resource' : 'Add Resource'}
            footer={
              <>
                <button className="btn btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
                <button className="btn btn-teal" onClick={handleSave} disabled={saving}>
                  {saving ? 'Saving…' : editTarget ? 'Save Changes' : 'Add Resource'}
                </button>
              </>
            }
          >
            <div className="form-group">
              <label className="form-label">Name *</label>
              <input className="form-input" value={form.name} onChange={(e) => field('name', e.target.value)} placeholder="Full name" />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Band</label>
                <select className="form-select" value={form.band} onChange={(e) => field('band', e.target.value)}>
                  <option value="">Select band</option>
                  {BAND_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">FTE</label>
                <input className="form-input" type="number" min="0.1" max="1" step="0.1" value={form.allocation_fte} onChange={(e) => field('allocation_fte', parseFloat(e.target.value))} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Primary Skill</label>
              <input className="form-input" value={form.primary_skill} onChange={(e) => field('primary_skill', e.target.value)} placeholder="e.g. AWS, Kubernetes, Terraform" />
            </div>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Track</label>
                <select className="form-select" value={form.track} onChange={(e) => field('track', e.target.value)}>
                  <option value="">Select track</option>
                  {TRACK_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Account</label>
                <select className="form-select" value={form.account_id} onChange={(e) => field('account_id', e.target.value)}>
                  <option value="">Select account</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  )
}
