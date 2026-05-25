import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  getCoefficients,
  updateCoefficient,
  tuneCoefficients,
  getImportHistory,
  importExcel,
  confirmImport
} from '../api/client.js'
import useStore from '../store/useStore.js'
import DataTable from '../components/DataTable.jsx'
import Modal from '../components/Modal.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

const TABS = ['Coefficients', 'Import History']

export default function Settings() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [activeTab, setActiveTab] = useState('Coefficients')

  // ── Coefficients state ──────────────────────────────────────
  const [coefficients, setCoefficients] = useState([])
  const [coeffLoading, setCoeffLoading] = useState(true)
  const [localVals, setLocalVals]       = useState({}) // { key: pendingValue }
  const [tuning, setTuning]             = useState(false)
  const [tuningResult, setTuningResult] = useState(null)
  const [applying, setApplying]         = useState(false)

  const loadCoefficients = useCallback(async () => {
    setCoeffLoading(true)
    try {
      const res = await getCoefficients()
      const data = res.data || []
      setCoefficients(Array.isArray(data) ? data : Object.entries(data).map(([key, val]) => (
        typeof val === 'object' ? { key, ...val } : { key, value: val, label: key }
      )))
      setLocalVals({})
    } catch (err) {
      showToast(`Failed to load coefficients: ${err.message}`, 'error')
    } finally {
      setCoeffLoading(false)
    }
  }, [])

  useEffect(() => { loadCoefficients() }, [loadCoefficients])

  const handleCoeffChange = (key, value) => {
    setLocalVals((prev) => ({ ...prev, [key]: value }))
  }

  const handleSaveCoeff = async (key) => {
    const value = parseFloat(localVals[key])
    if (isNaN(value)) { showToast('Invalid value', 'warning'); return }
    try {
      await updateCoefficient(key, value)
      setCoefficients((prev) => prev.map((c) => c.key === key ? { ...c, value } : c))
      setLocalVals((prev) => { const n = { ...prev }; delete n[key]; return n })
      showToast(`Coefficient "${key}" updated`, 'success')
    } catch (err) {
      showToast(`Failed to update: ${err.message}`, 'error')
    }
  }

  const handleTune = async () => {
    setTuning(true)
    setTuningResult(null)
    try {
      const res = await tuneCoefficients()
      setTuningResult(res.data)
    } catch (err) {
      showToast(`Tuning failed: ${err.message}`, 'error')
    } finally {
      setTuning(false)
    }
  }

  const handleApplyTuned = async () => {
    if (!tuningResult?.proposed_coefficients) return
    setApplying(true)
    try {
      const entries = Object.entries(tuningResult.proposed_coefficients)
      await Promise.all(entries.map(([key, value]) => updateCoefficient(key, value)))
      showToast('Tuned coefficients applied', 'success')
      setTuningResult(null)
      loadCoefficients()
    } catch (err) {
      showToast(`Apply failed: ${err.message}`, 'error')
    } finally {
      setApplying(false)
    }
  }

  // ── Import History state ────────────────────────────────────
  const [importHistory, setImportHistory] = useState([])
  const [importLoading, setImportLoading] = useState(false)
  const [dragActive, setDragActive]       = useState(false)
  const [uploading, setUploading]         = useState(false)
  const [previewData, setPreviewData]     = useState(null)
  const [previewOpen, setPreviewOpen]     = useState(false)
  const [confirmingImport, setConfirmingImport] = useState(false)
  const fileInputRef = useRef(null)

  const loadHistory = useCallback(async () => {
    setImportLoading(true)
    try {
      const res = await getImportHistory()
      setImportHistory(res.data || [])
    } catch (err) {
      showToast(`Failed to load import history: ${err.message}`, 'error')
    } finally {
      setImportLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab === 'Import History') loadHistory()
  }, [activeTab, loadHistory])

  const handleFileDrop = async (files) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      showToast('Please upload an Excel file (.xlsx)', 'warning')
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await importExcel(fd)
      setPreviewData(res.data)
      setPreviewOpen(true)
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error')
    } finally {
      setUploading(false)
    }
  }

  const handleConfirmImport = async () => {
    if (!previewData?.import_id) {
      showToast('No import ID to confirm', 'error')
      return
    }
    setConfirmingImport(true)
    try {
      // import_id goes in the URL path — POST /api/import/excel/{import_id}/confirm
      await confirmImport(previewData.import_id)
      showToast('Import confirmed — data is now live', 'success')
      setPreviewOpen(false)
      setPreviewData(null)
      loadHistory()
    } catch (err) {
      showToast(`Confirm failed: ${err.message}`, 'error')
    } finally {
      setConfirmingImport(false)
    }
  }

  const onDragOver = (e) => { e.preventDefault(); setDragActive(true) }
  const onDragLeave = () => setDragActive(false)
  const onDrop = (e) => {
    e.preventDefault()
    setDragActive(false)
    handleFileDrop(e.dataTransfer.files)
  }

  const importHistoryColumns = [
    { key: 'filename',    label: 'Filename',  sortable: true },
    { key: 'imported_at', label: 'Imported',  sortable: true, render: (v) => v ? new Date(v).toLocaleString() : '—' },
    { key: 'accounts',    label: 'Accounts',  align: 'center', render: (v) => v ?? '—' },
    { key: 'rows',        label: 'Rows',       align: 'center', render: (v) => v ?? '—' },
    {
      key: 'status', label: 'Status', render: (v) => (
        <span className={`badge ${v === 'success' ? 'badge-live' : v === 'partial' ? 'badge-build' : 'badge-retired'}`}>
          {v || '—'}
        </span>
      )
    },
    { key: 'notes', label: 'Notes', render: (v) => v ? <span style={{ fontSize: '0.75rem', color: 'var(--txt-muted)' }}>{v}</span> : '—' }
  ]

  return (
    <div className="view animate-fade-in">
      <div className="view-header">
        <h1>Settings</h1>
        <p>Manage coefficients and data imports</p>
      </div>

      {/* Tab Bar */}
      <div style={{ display: 'flex', gap: '0.25rem', borderBottom: '1px solid var(--border)', marginBottom: '1.5rem' }}>
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '0.6rem 1rem', fontSize: '0.85rem', fontWeight: 600,
              color: activeTab === tab ? 'var(--teal)' : 'var(--txt-muted)',
              borderBottom: activeTab === tab ? '2px solid var(--teal)' : '2px solid transparent',
              marginBottom: '-1px', transition: 'color 0.15s, border-color 0.15s'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── COEFFICIENTS TAB ── */}
      {activeTab === 'Coefficients' && (
        <div>
          {/* Tuning button */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button
              className="btn btn-teal"
              style={{ fontSize: '0.9rem', padding: '0.5rem 1.25rem' }}
              onClick={handleTune}
              disabled={tuning}
            >
              {tuning ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ display: 'inline-block', width: '14px', height: '14px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                  Running Ridge regression + LOOCV…
                </span>
              ) : 'Run Coefficient Tuning'}
            </button>
          </div>

          {/* Tuning results card */}
          {tuningResult && (
            <div className="tuning-results-card" style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <h3 style={{ fontFamily: 'var(--font-display)' }}>Tuning Results</h3>
                <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => setTuningResult(null)}>Dismiss</button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
                {tuningResult.loocv_mae !== undefined && (
                  <div style={{ fontSize: '0.85rem', color: 'var(--txt-muted)' }}>
                    LOOCV MAE: <strong style={{ color: 'var(--txt)' }}>{tuningResult.loocv_mae?.toFixed(1)} FTE</strong>
                  </div>
                )}
                {tuningResult.mape !== undefined && (
                  <div style={{ fontSize: '0.85rem', color: 'var(--txt-muted)' }}>
                    MAPE: <strong style={{ color: 'var(--txt)' }}>{tuningResult.mape?.toFixed(1)}%</strong>
                  </div>
                )}
                {tuningResult.confidence && (
                  <span className={`badge ${tuningResult.confidence === 'HIGH' ? 'badge-live' : tuningResult.confidence === 'MEDIUM' ? 'badge-build' : 'badge-planned'}`}>
                    {tuningResult.confidence}
                  </span>
                )}
              </div>

              {tuningResult.recommendation && (
                <div style={{ fontSize: '0.85rem', color: 'var(--amber)', marginBottom: '1rem', fontWeight: 600 }}>
                  Recommendation: {tuningResult.recommendation}
                  {tuningResult.improvement_pct !== undefined && (
                    <span style={{ color: 'var(--txt-muted)', fontWeight: 400 }}> — {tuningResult.improvement_pct?.toFixed(1)}% improvement over current</span>
                  )}
                </div>
              )}

              {/* Per-account predictions */}
              {tuningResult.per_account_predictions && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--txt-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Per-account predictions</div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Account</th>
                          <th style={{ textAlign: 'right' }}>Actual FTE</th>
                          <th style={{ textAlign: 'right' }}>Predicted FTE</th>
                          <th style={{ textAlign: 'right' }}>Delta</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tuningResult.per_account_predictions.map((p) => {
                          const delta = p.predicted - p.actual
                          const deltaPct = p.actual ? (delta / p.actual * 100) : 0
                          return (
                            <tr key={p.account}>
                              <td>{p.account}</td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{p.actual?.toFixed(1)}</td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{p.predicted?.toFixed(1)}</td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: delta > 0 ? 'var(--amber)' : 'var(--green)' }}>
                                {delta > 0 ? '+' : ''}{deltaPct.toFixed(1)}%
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Proposed coefficient changes */}
              {tuningResult.proposed_coefficients && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--txt-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>Proposed coefficient changes</div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Coefficient</th><th style={{ textAlign: 'right' }}>Current</th><th style={{ textAlign: 'right' }}>Proposed</th><th style={{ textAlign: 'right' }}>Change</th></tr>
                      </thead>
                      <tbody>
                        {Object.entries(tuningResult.proposed_coefficients).map(([key, proposed]) => {
                          const current = coefficients.find((c) => c.key === key)?.value ?? 0
                          const changePct = current ? ((proposed - current) / current * 100) : 0
                          return (
                            <tr key={key}>
                              <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{key}</td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{current?.toFixed(1)}</td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--teal)' }}>{proposed?.toFixed(1)}</td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: changePct > 0 ? 'var(--amber)' : 'var(--green)' }}>
                                {changePct > 0 ? '+' : ''}{changePct.toFixed(1)}% {changePct > 0 ? '↑' : '↓'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button className="btn" onClick={() => setTuningResult(null)}>Keep Current</button>
                <button className="btn btn-teal" onClick={handleApplyTuned} disabled={applying}>
                  {applying ? 'Applying…' : 'Apply Recommended Coefficients'}
                </button>
              </div>
            </div>
          )}

          {/* Coefficients Table */}
          {coeffLoading ? (
            <LoadingSpinner message="Loading coefficients…" />
          ) : (
            <div className="coefficient-table table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Coefficient Key</th>
                    <th>Category</th>
                    <th style={{ textAlign: 'right' }}>Current Value</th>
                    <th>Description</th>
                    {editMode && <th style={{ width: '100px' }}>Edit</th>}
                  </tr>
                </thead>
                <tbody>
                  {coefficients.length === 0 ? (
                    <tr><td colSpan={editMode ? 5 : 4} className="table-empty">No coefficients found</td></tr>
                  ) : (
                    coefficients.map((c) => {
                      const key = c.key || c.name
                      const isPending = localVals[key] !== undefined
                      return (
                        <tr key={key}>
                          <td>
                            <code style={{ fontSize: '0.8rem', color: 'var(--teal)' }}>{key}</code>
                          </td>
                          <td>
                            <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{c.category || '—'}</span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {editMode ? (
                              <input
                                className="num-input"
                                type="number"
                                step="0.1"
                                value={isPending ? localVals[key] : (c.value ?? '')}
                                onChange={(e) => handleCoeffChange(key, e.target.value)}
                                style={{ borderColor: isPending ? 'var(--amber)' : undefined }}
                              />
                            ) : (
                              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--txt)' }}>{c.value ?? '—'}</span>
                            )}
                          </td>
                          <td style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{c.description || c.label || '—'}</td>
                          {editMode && (
                            <td>
                              {isPending && (
                                <button className="btn btn-teal" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => handleSaveCoeff(key)}>
                                  Save
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── IMPORT HISTORY TAB ── */}
      {activeTab === 'Import History' && (
        <div>
          {/* Drop Zone */}
          <div
            className={`drop-zone${dragActive ? ' drop-zone-active' : ''}`}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              style={{ display: 'none' }}
              onChange={(e) => handleFileDrop(e.target.files)}
            />
            {uploading ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: '28px', height: '28px', border: '3px solid var(--border)', borderTop: '3px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                <span style={{ color: 'var(--txt-muted)', fontSize: '0.85rem' }}>Uploading…</span>
              </div>
            ) : (
              <>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📎</div>
                <div style={{ fontWeight: 600, color: 'var(--txt)', marginBottom: '0.25rem' }}>Drop an Excel file here or click to browse</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>Accepts CIS_Operations_Overview.xlsx format — any number of files</div>
              </>
            )}
          </div>

          {/* History Table */}
          <div style={{ marginTop: '1.5rem' }}>
            <div className="section-title" style={{ marginBottom: '0.75rem' }}>Import History</div>
            {importLoading ? (
              <LoadingSpinner message="Loading import history…" />
            ) : (
              <DataTable
                columns={importHistoryColumns}
                data={importHistory}
                emptyMessage="No imports yet — upload an Excel file above"
              />
            )}
          </div>
        </div>
      )}

      {/* ── IMPORT PREVIEW MODAL ── */}
      <Modal
        isOpen={previewOpen}
        onClose={() => { setPreviewOpen(false); setPreviewData(null) }}
        title="Import Preview"
        width="560px"
        footer={
          <>
            <button className="btn" onClick={() => { setPreviewOpen(false); setPreviewData(null) }}>Cancel</button>
            <button className="btn btn-teal" onClick={handleConfirmImport} disabled={confirmingImport}>
              {confirmingImport ? 'Confirming…' : 'Confirm Import'}
            </button>
          </>
        }
      >
        {previewData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {previewData.accounts_found !== undefined && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
                <span>{previewData.accounts_found} account{previewData.accounts_found !== 1 ? 's' : ''} found
                  {previewData.account_names?.length ? `: ${previewData.account_names.join(', ')}` : ''}</span>
              </div>
            )}
            {previewData.accounts_updated !== undefined && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
                <span>{previewData.accounts_updated} existing account{previewData.accounts_updated !== 1 ? 's' : ''} will be updated</span>
              </div>
            )}
            {previewData.accounts_new !== undefined && previewData.accounts_new > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
                <span>{previewData.accounts_new} new account{previewData.accounts_new !== 1 ? 's' : ''} will be created
                  {previewData.new_account_names?.length ? `: ${previewData.new_account_names.join(', ')}` : ''}</span>
              </div>
            )}
            {(previewData.activities_count !== undefined || previewData.resources_count !== undefined || previewData.automations_count !== undefined) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--amber)', fontWeight: 700 }}>⚠</span>
                <span>
                  {[
                    previewData.activities_count !== undefined && `${previewData.activities_count} activities`,
                    previewData.resources_count  !== undefined && `${previewData.resources_count} resources`,
                    previewData.automations_count !== undefined && `${previewData.automations_count} automations`
                  ].filter(Boolean).join(', ')}
                </span>
              </div>
            )}
            {previewData.warnings?.map((w, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--amber)' }}>
                <span>⚠</span><span>{w}</span>
              </div>
            ))}
            <div className="divider" />
            <p style={{ fontSize: '0.78rem', color: 'var(--txt-faint)' }}>
              Review the changes above, then click Confirm Import to apply them to the database.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
