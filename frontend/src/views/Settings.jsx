import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  getCoefficients,
  updateCoefficient,
  tuneCoefficients,
  getImportHistory,
  importExcel,
  confirmImport,
  importAccount,
  confirmAccountImport,
  importTicketData,
  confirmTicketImport,
  getBandRates,
  updateBandRate,
  exportExcel,
  downloadTicketTemplate,
  downloadAccountTemplate,
  getAccounts,
} from '../api/client.js'
import useStore from '../store/useStore.js'
import DataTable from '../components/DataTable.jsx'
import Modal from '../components/Modal.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

const TABS = ['Coefficients', 'Band Rates', 'Import', 'Export']

// ── helper: trigger a browser file download from a blob ──────
function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob)
  const a   = document.createElement('a')
  a.href    = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

export default function Settings() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [activeTab, setActiveTab] = useState('Coefficients')

  // ── Coefficients state ──────────────────────────────────────
  const [coefficients, setCoefficients] = useState([])
  const [coeffLoading, setCoeffLoading] = useState(true)
  const [localVals, setLocalVals]       = useState({})
  const [tuning, setTuning]             = useState(false)
  const [tuningResult, setTuningResult] = useState(null)
  const [applying, setApplying]         = useState(false)

  const loadCoefficients = useCallback(async () => {
    setCoeffLoading(true)
    try {
      const res  = await getCoefficients()
      const data = res.data || []
      setCoefficients(
        Array.isArray(data)
          ? data
          : Object.entries(data).map(([key, val]) =>
              typeof val === 'object' ? { key, ...val } : { key, value: val, label: key }
            )
      )
      setLocalVals({})
    } catch (err) {
      showToast(`Failed to load coefficients: ${err.message}`, 'error')
    } finally {
      setCoeffLoading(false)
    }
  }, [])

  useEffect(() => { loadCoefficients() }, [loadCoefficients])

  const handleCoeffChange = (key, value) =>
    setLocalVals((prev) => ({ ...prev, [key]: value }))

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
    setTuning(true); setTuningResult(null)
    try {
      const res = await tuneCoefficients()
      setTuningResult(res.data)
    } catch (err) {
      showToast(`Tuning failed: ${err.message}`, 'error')
    } finally { setTuning(false) }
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
    } finally { setApplying(false) }
  }

  // ── Band Rates state ────────────────────────────────────────
  const [bandRates, setBandRates]       = useState([])
  const [bandLoading, setBandLoading]   = useState(false)
  const [bandLocalVals, setBandLocalVals] = useState({}) // { band: { monthly_rate_usd, notes } }
  const [bandSaving, setBandSaving]     = useState({})   // { band: bool }

  const loadBandRates = useCallback(async () => {
    setBandLoading(true)
    try {
      const res = await getBandRates()
      setBandRates(res.data || [])
      setBandLocalVals({})
    } catch (err) {
      showToast(`Failed to load band rates: ${err.message}`, 'error')
    } finally { setBandLoading(false) }
  }, [])

  useEffect(() => {
    if (activeTab === 'Band Rates') loadBandRates()
  }, [activeTab, loadBandRates])

  const handleBandChange = (band, field, value) =>
    setBandLocalVals((prev) => ({
      ...prev,
      [band]: { ...(prev[band] || {}), [field]: value },
    }))

  const handleSaveBand = async (band) => {
    const pending = bandLocalVals[band] || {}
    const rateStr = pending.monthly_rate_usd
    if (rateStr === undefined || rateStr === '') {
      showToast('Enter a rate value', 'warning'); return
    }
    const rate = parseFloat(rateStr)
    if (isNaN(rate) || rate < 0) { showToast('Invalid rate', 'warning'); return }

    setBandSaving((s) => ({ ...s, [band]: true }))
    try {
      const payload = { monthly_rate_usd: rate }
      if (pending.notes !== undefined) payload.notes = pending.notes
      await updateBandRate(band, payload)
      setBandRates((prev) =>
        prev.map((b) => b.band === band ? { ...b, ...payload } : b)
      )
      setBandLocalVals((prev) => { const n = { ...prev }; delete n[band]; return n })
      showToast(`Band ${band} rate updated`, 'success')
    } catch (err) {
      showToast(`Failed to update ${band}: ${err.message}`, 'error')
    } finally { setBandSaving((s) => ({ ...s, [band]: false })) }
  }

  // ── Import state ────────────────────────────────────────────
  const [importHistory, setImportHistory] = useState([])
  const [importLoading, setImportLoading] = useState(false)

  // Main overview upload (single or batch)
  const [dragActive, setDragActive]         = useState(false)
  const [uploading, setUploading]           = useState(false)
  const [previewData, setPreviewData]       = useState(null)
  const [previewOpen, setPreviewOpen]       = useState(false)
  const [confirmingImport, setConfirmingImport] = useState(false)
  const fileInputRef = useRef(null)

  // Batch multi-file state
  const [batchFiles, setBatchFiles]         = useState([])   // [{ file, status, result }]
  const [batchRunning, setBatchRunning]     = useState(false)
  const batchFileInputRef = useRef(null)

  // Ticket data upload
  const [ticketDragActive, setTicketDragActive] = useState(false)
  const [ticketUploading, setTicketUploading]   = useState(false)
  const [ticketPreviewData, setTicketPreviewData] = useState(null)
  const [ticketPreviewOpen, setTicketPreviewOpen] = useState(false)
  const [ticketConfirming, setTicketConfirming]   = useState(false)
  const ticketFileRef = useRef(null)

  const loadHistory = useCallback(async () => {
    setImportLoading(true)
    try {
      const res = await getImportHistory()
      setImportHistory(res.data || [])
    } catch (err) {
      showToast(`Failed to load import history: ${err.message}`, 'error')
    } finally { setImportLoading(false) }
  }, [])

  useEffect(() => {
    if (activeTab === 'Import') loadHistory()
  }, [activeTab, loadHistory])

  // ── Single file (overview) upload ──
  const handleFileDrop = async (files) => {
    if (!files || files.length === 0) return

    // Multiple files → batch mode
    if (files.length > 1) {
      const validFiles = Array.from(files).filter(
        (f) => f.name.endsWith('.xlsx') || f.name.endsWith('.xls')
      )
      if (validFiles.length === 0) {
        showToast('No valid Excel files found', 'warning'); return
      }
      setBatchFiles(validFiles.map((f) => ({ file: f, status: 'pending', result: null })))
      return
    }

    // Single file → preview flow
    const file = files[0]
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      showToast('Please upload an Excel file (.xlsx)', 'warning'); return
    }
    setUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await importExcel(fd)
      setPreviewData(res.data); setPreviewOpen(true)
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error')
    } finally { setUploading(false) }
  }

  const handleConfirmImport = async () => {
    if (!previewData?.import_id) { showToast('No import ID', 'error'); return }
    setConfirmingImport(true)
    try {
      await confirmImport(previewData.import_id)
      showToast('Import confirmed — data is now live', 'success')
      setPreviewOpen(false); setPreviewData(null)
      loadHistory()
    } catch (err) {
      showToast(`Confirm failed: ${err.message}`, 'error')
    } finally { setConfirmingImport(false) }
  }

  // ── Batch import ──
  const runBatchImport = async () => {
    setBatchRunning(true)
    const updated = [...batchFiles]
    for (let i = 0; i < updated.length; i++) {
      const item = updated[i]
      if (item.status !== 'pending') continue
      updated[i] = { ...item, status: 'uploading' }
      setBatchFiles([...updated])
      try {
        const fd = new FormData(); fd.append('file', item.file)
        const stageRes  = await importExcel(fd)
        const importId  = stageRes.data.import_id
        const commitRes = await confirmImport(importId)
        updated[i] = { ...item, status: 'done', result: commitRes.data }
      } catch (err) {
        updated[i] = { ...item, status: 'error', result: { error: err.message } }
      }
      setBatchFiles([...updated])
    }
    setBatchRunning(false)
    showToast(`Batch import complete — ${updated.filter((f) => f.status === 'done').length}/${updated.length} succeeded`, 'success')
    loadHistory()
  }

  const clearBatch = () => setBatchFiles([])

  // ── Ticket data upload ──
  const handleTicketDrop = async (files) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      showToast('Please upload an Excel file (.xlsx)', 'warning'); return
    }
    setTicketUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await importTicketData(fd)
      setTicketPreviewData(res.data); setTicketPreviewOpen(true)
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error')
    } finally { setTicketUploading(false) }
  }

  const handleConfirmTicketImport = async () => {
    if (!ticketPreviewData?.import_id) { showToast('No import ID', 'error'); return }
    setTicketConfirming(true)
    try {
      await confirmTicketImport(ticketPreviewData.import_id)
      showToast('Ticket data imported successfully', 'success')
      setTicketPreviewOpen(false); setTicketPreviewData(null)
      loadHistory()
    } catch (err) {
      showToast(`Confirm failed: ${err.message}`, 'error')
    } finally { setTicketConfirming(false) }
  }

  // ── Per-account import state ────────────────────────────────
  const [acctDragActive, setAcctDragActive]     = useState(false)
  const [acctUploading, setAcctUploading]       = useState(false)
  const [acctPreviewData, setAcctPreviewData]   = useState(null)
  const [acctPreviewOpen, setAcctPreviewOpen]   = useState(false)
  const [acctConfirming, setAcctConfirming]     = useState(false)
  const acctFileRef = useRef(null)

  // ── Template download state ──────────────────────────────────
  const [tplAccountId, setTplAccountId]         = useState('')
  const [tplAccounts, setTplAccounts]           = useState([])
  const [tplAccountsLoaded, setTplAccountsLoaded] = useState(false)
  const [dlTicket, setDlTicket]                 = useState(false)
  const [dlAccount, setDlAccount]               = useState(false)

  const loadTplAccounts = useCallback(async () => {
    if (tplAccountsLoaded) return
    try {
      const res = await getAccounts()
      setTplAccounts(res.data || [])
      setTplAccountsLoaded(true)
    } catch {}
  }, [tplAccountsLoaded])

  useEffect(() => {
    if (activeTab === 'Import') loadTplAccounts()
  }, [activeTab, loadTplAccounts])

  const handleDownloadTicketTpl = async () => {
    setDlTicket(true)
    try {
      const acctId = tplAccountId ? parseInt(tplAccountId) : null
      const res = await downloadTicketTemplate(acctId)
      const acctName = tplAccounts.find((a) => a.id === acctId)?.name || 'Template'
      downloadBlob(res.data, `Ticket_Data_${acctName.replace(/ /g, '_')}.xlsx`)
    } catch (err) {
      showToast(`Download failed: ${err.message}`, 'error')
    } finally { setDlTicket(false) }
  }

  const handleDownloadAccountTpl = async () => {
    setDlAccount(true)
    try {
      const acctId = tplAccountId ? parseInt(tplAccountId) : null
      const res = await downloadAccountTemplate(acctId)
      const acctName = tplAccounts.find((a) => a.id === acctId)?.name || 'New_Account'
      downloadBlob(res.data, `Account_${acctName.replace(/ /g, '_')}.xlsx`)
    } catch (err) {
      showToast(`Download failed: ${err.message}`, 'error')
    } finally { setDlAccount(false) }
  }

  const handleAcctDrop = async (files) => {
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      showToast('Please upload an Excel file (.xlsx)', 'warning'); return
    }
    setAcctUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const res = await importAccount(fd)
      setAcctPreviewData(res.data); setAcctPreviewOpen(true)
    } catch (err) {
      showToast(`Upload failed: ${err.message}`, 'error')
    } finally { setAcctUploading(false) }
  }

  const handleConfirmAcctImport = async () => {
    if (!acctPreviewData?.import_id) { showToast('No import ID', 'error'); return }
    setAcctConfirming(true)
    try {
      await confirmAccountImport(acctPreviewData.import_id)
      showToast('Account data imported successfully', 'success')
      setAcctPreviewOpen(false); setAcctPreviewData(null)
      loadHistory()
    } catch (err) {
      showToast(`Confirm failed: ${err.message}`, 'error')
    } finally { setAcctConfirming(false) }
  }

  // drag helpers (reusable)
  const makeDrag = (setActive) => ({
    onDragOver:  (e) => { e.preventDefault(); setActive(true) },
    onDragLeave: ()  => setActive(false),
    onDrop:      (e, handler) => { e.preventDefault(); setActive(false); handler(e.dataTransfer.files) },
  })
  const mainDrag   = makeDrag(setDragActive)
  const ticketDrag = makeDrag(setTicketDragActive)
  const acctDrag   = makeDrag(setAcctDragActive)

  const importHistoryColumns = [
    { key: 'filename',    label: 'Filename',  sortable: true },
    { key: 'imported_at', label: 'Imported',  sortable: true, render: (v) => v ? new Date(v).toLocaleString() : '—' },
    { key: 'accounts_affected', label: 'Accounts', align: 'center',
      render: (v) => {
        try { const arr = JSON.parse(v || '[]'); return arr.length > 0 ? arr.join(', ') : '—' }
        catch { return v || '—' }
      }
    },
    { key: 'rows_imported', label: 'Rows', align: 'center', render: (v) => v ?? '—' },
    {
      key: 'status', label: 'Status', render: (v) => (
        <span className={`badge ${v === 'success' ? 'badge-live' : v === 'partial' ? 'badge-build' : 'badge-retired'}`}>
          {v || '—'}
        </span>
      )
    },
    { key: 'notes', label: 'Notes', render: (v) => v
      ? <span style={{ fontSize: '0.75rem', color: 'var(--txt-muted)' }}>{v}</span>
      : '—'
    }
  ]

  // ── Export state ────────────────────────────────────────────
  const [exportAccounts, setExportAccounts] = useState([])
  const [exportAccountsLoading, setExportAccountsLoading] = useState(false)
  const [selectedExportIds, setSelectedExportIds] = useState([]) // [] = all
  const [exporting, setExporting] = useState(false)

  const loadExportAccounts = useCallback(async () => {
    setExportAccountsLoading(true)
    try {
      const res = await getAccounts()
      setExportAccounts(res.data || [])
    } catch (err) {
      showToast(`Failed to load accounts: ${err.message}`, 'error')
    } finally { setExportAccountsLoading(false) }
  }, [])

  useEffect(() => {
    if (activeTab === 'Export') loadExportAccounts()
  }, [activeTab, loadExportAccounts])

  const toggleExportAccount = (id) =>
    setSelectedExportIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )

  const handleExport = async () => {
    setExporting(true)
    try {
      const params = selectedExportIds.length > 0
        ? { account_ids: selectedExportIds.join(',') }
        : {}
      const res  = await exportExcel(params)
      const today = new Date().toISOString().slice(0, 10)
      downloadBlob(res.data, `CIS_Operations_Export_${today}.xlsx`)
      showToast('Excel export downloaded', 'success')
    } catch (err) {
      showToast(`Export failed: ${err.message}`, 'error')
    } finally { setExporting(false) }
  }

  // ── Shared styles ───────────────────────────────────────────
  const sectionTitle = {
    fontSize: '0.75rem', fontWeight: 700, color: 'var(--txt-faint)',
    textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.75rem',
  }

  return (
    <div className="view animate-fade-in">
      <div className="view-header">
        <h1>Settings</h1>
        <p>Manage coefficients, band rates, data imports and exports</p>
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
              marginBottom: '-1px', transition: 'color 0.15s, border-color 0.15s',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════
          COEFFICIENTS TAB
         ════════════════════════════════════════════════════════ */}
      {activeTab === 'Coefficients' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button className="btn btn-teal" style={{ fontSize: '0.9rem', padding: '0.5rem 1.25rem' }}
              onClick={handleTune} disabled={tuning}>
              {tuning ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ display: 'inline-block', width: '14px', height: '14px', border: '2px solid var(--border-med)', borderTop: '2px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                  Running Ridge regression + LOOCV…
                </span>
              ) : 'Run Coefficient Tuning'}
            </button>
          </div>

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

              {tuningResult.per_account_predictions && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={sectionTitle}>Per-account predictions</div>
                  <div className="table-wrap">
                    <table><thead><tr>
                      <th>Account</th>
                      <th style={{ textAlign: 'right' }}>Actual FTE</th>
                      <th style={{ textAlign: 'right' }}>Predicted FTE</th>
                      <th style={{ textAlign: 'right' }}>Delta</th>
                    </tr></thead><tbody>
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
                    </tbody></table>
                  </div>
                </div>
              )}

              {tuningResult.proposed_coefficients && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={sectionTitle}>Proposed coefficient changes</div>
                  <div className="table-wrap">
                    <table><thead><tr>
                      <th>Coefficient</th>
                      <th style={{ textAlign: 'right' }}>Current</th>
                      <th style={{ textAlign: 'right' }}>Proposed</th>
                      <th style={{ textAlign: 'right' }}>Change</th>
                    </tr></thead><tbody>
                      {Object.entries(tuningResult.proposed_coefficients).map(([key, proposed]) => {
                        const current = coefficients.find((c) => c.key === key)?.value ?? 0
                        const changePct = current ? ((proposed - current) / current * 100) : 0
                        return (
                          <tr key={key}>
                            <td><code style={{ fontSize: '0.8rem', color: 'var(--teal)' }}>{key}</code></td>
                            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{current?.toFixed(1)}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--teal)' }}>{proposed?.toFixed(1)}</td>
                            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: changePct > 0 ? 'var(--amber)' : 'var(--green)' }}>
                              {changePct > 0 ? '+' : ''}{changePct.toFixed(1)}% {changePct > 0 ? '↑' : '↓'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody></table>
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

          {coeffLoading ? (
            <LoadingSpinner message="Loading coefficients…" />
          ) : (
            <div className="coefficient-table table-wrap">
              <table><thead><tr>
                <th>Coefficient Key</th>
                <th>Category</th>
                <th style={{ textAlign: 'right' }}>Current Value</th>
                <th>Description</th>
                {editMode && <th style={{ width: '100px' }}>Edit</th>}
              </tr></thead><tbody>
                {coefficients.length === 0
                  ? <tr><td colSpan={editMode ? 5 : 4} className="table-empty">No coefficients found</td></tr>
                  : coefficients.map((c) => {
                    const key = c.key || c.name
                    const isPending = localVals[key] !== undefined
                    return (
                      <tr key={key}>
                        <td><code style={{ fontSize: '0.8rem', color: 'var(--teal)' }}>{key}</code></td>
                        <td><span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{c.category || '—'}</span></td>
                        <td style={{ textAlign: 'right' }}>
                          {editMode ? (
                            <input className="num-input" type="number" step="0.1"
                              value={isPending ? localVals[key] : (c.value ?? '')}
                              onChange={(e) => handleCoeffChange(key, e.target.value)}
                              style={{ borderColor: isPending ? 'var(--amber)' : undefined }} />
                          ) : (
                            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--txt)' }}>{c.value ?? '—'}</span>
                          )}
                        </td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{c.description || c.label || '—'}</td>
                        {editMode && (
                          <td>
                            {isPending && (
                              <button className="btn btn-teal" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }}
                                onClick={() => handleSaveCoeff(key)}>Save</button>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })
                }
              </tbody></table>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          BAND RATES TAB
         ════════════════════════════════════════════════════════ */}
      {activeTab === 'Band Rates' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <p style={{ color: 'var(--txt-muted)', fontSize: '0.85rem' }}>
              Monthly USD cost per band — used in contract estimates and cost roll-ups.
            </p>
            <button className="btn btn-ghost" style={{ fontSize: '0.8rem' }} onClick={loadBandRates}>
              ↻ Refresh
            </button>
          </div>

          {bandLoading ? (
            <LoadingSpinner message="Loading band rates…" />
          ) : bandRates.length === 0 ? (
            <div className="empty-state">No band rates found — seed the DB or re-import the overview file.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '80px' }}>Band</th>
                    <th style={{ textAlign: 'right' }}>Monthly Rate (USD)</th>
                    <th>Notes</th>
                    {editMode && <th style={{ width: '80px' }}>Save</th>}
                  </tr>
                </thead>
                <tbody>
                  {bandRates.map((b) => {
                    const pending = bandLocalVals[b.band] || {}
                    const rateVal = pending.monthly_rate_usd !== undefined
                      ? pending.monthly_rate_usd
                      : b.monthly_rate_usd
                    const notesVal = pending.notes !== undefined
                      ? pending.notes
                      : (b.notes || '')
                    const isDirty = pending.monthly_rate_usd !== undefined || pending.notes !== undefined

                    return (
                      <tr key={b.band}>
                        <td>
                          <span style={{
                            display: 'inline-block', fontFamily: 'var(--font-mono)',
                            fontWeight: 700, fontSize: '0.85rem',
                            background: 'rgba(19,168,158,0.12)', color: 'var(--teal)',
                            padding: '0.15rem 0.5rem', borderRadius: '4px',
                          }}>{b.band}</span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {editMode ? (
                            <input
                              className="num-input"
                              type="number"
                              min="0"
                              step="100"
                              value={rateVal}
                              onChange={(e) => handleBandChange(b.band, 'monthly_rate_usd', e.target.value)}
                              style={{ borderColor: isDirty ? 'var(--amber)' : undefined, width: '120px' }}
                            />
                          ) : (
                            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--txt)' }}>
                              ${b.monthly_rate_usd.toLocaleString()}
                            </span>
                          )}
                        </td>
                        <td>
                          {editMode ? (
                            <input
                              type="text"
                              value={notesVal}
                              onChange={(e) => handleBandChange(b.band, 'notes', e.target.value)}
                              placeholder="Optional notes…"
                              style={{
                                background: 'transparent', border: '1px solid var(--border)',
                                borderRadius: '4px', padding: '0.2rem 0.5rem',
                                color: 'var(--txt)', fontSize: '0.8rem', width: '100%',
                              }}
                            />
                          ) : (
                            <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>{b.notes || '—'}</span>
                          )}
                        </td>
                        {editMode && (
                          <td>
                            {isDirty && (
                              <button
                                className="btn btn-teal"
                                style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }}
                                onClick={() => handleSaveBand(b.band)}
                                disabled={bandSaving[b.band]}
                              >
                                {bandSaving[b.band] ? '…' : 'Save'}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {!editMode && (
            <p style={{ marginTop: '1rem', fontSize: '0.78rem', color: 'var(--txt-faint)' }}>
              Enable Edit Mode (top-right toggle) to modify band rates.
            </p>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          IMPORT TAB
         ════════════════════════════════════════════════════════ */}
      {activeTab === 'Import' && (
        <div>

          {/* Step 1: Download Templates */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.25rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--txt)', marginBottom: '0.75rem' }}>
              Step 1 — Download a Template
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--txt-muted)', marginBottom: '0.9rem', lineHeight: 1.55 }}>
              Select an existing account to download a pre-filled template, or leave blank for a blank template. Fill in your data, then upload below.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                value={tplAccountId}
                onChange={(e) => setTplAccountId(e.target.value)}
                style={{
                  background: 'var(--surface2)', border: '1px solid var(--border)',
                  borderRadius: '6px', padding: '0.4rem 0.75rem',
                  color: 'var(--txt)', fontSize: '0.84rem', minWidth: '180px',
                }}
              >
                <option value="">— Blank template —</option>
                {tplAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <button className="btn btn-ghost" style={{ fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                onClick={handleDownloadTicketTpl} disabled={dlTicket}>
                {dlTicket ? '…' : '⬇'} Ticket Data Template
              </button>
              <button className="btn btn-ghost" style={{ fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                onClick={handleDownloadAccountTpl} disabled={dlAccount}>
                {dlAccount ? '…' : '⬇'} Account / Cloud Estate Template
              </button>
            </div>
            <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--txt-faint)' }}>
                Ticket template — 4 columns: Ticket Type | Category | Volume/Month | Effort (hrs)
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--txt-faint)' }}>
                Account template — 4 sheets: Account Info | Cloud Estate | Resources | Activity Scope
              </span>
            </div>
          </div>

          {/* Step 2: Upload cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem', marginBottom: '1.5rem' }}>

            {/* Card 1: Account / Cloud Estate */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ marginBottom: '0.75rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--txt)', marginBottom: '0.2rem' }}>
                  Account / Cloud Estate
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>
                  Upload Account_&lt;name&gt;.xlsx — creates or updates account, cloud estate, resources and activity scope.
                </div>
              </div>
              <div
                className={`drop-zone${acctDragActive ? ' drop-zone-active' : ''}`}
                style={{ padding: '1.25rem 1rem', minHeight: '90px' }}
                onDragOver={acctDrag.onDragOver}
                onDragLeave={acctDrag.onDragLeave}
                onDrop={(e) => acctDrag.onDrop(e, handleAcctDrop)}
                onClick={() => acctFileRef.current?.click()}
              >
                <input ref={acctFileRef} type="file" accept=".xlsx,.xls"
                  style={{ display: 'none' }}
                  onChange={(e) => handleAcctDrop(e.target.files)} />
                {acctUploading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: '22px', height: '22px', border: '3px solid var(--border)', borderTop: '3px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                    <span style={{ color: 'var(--txt-muted)', fontSize: '0.8rem' }}>Uploading…</span>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: '1.3rem', marginBottom: '0.25rem' }}>🏢</div>
                    <div style={{ fontWeight: 600, color: 'var(--txt)', fontSize: '0.82rem', marginBottom: '0.15rem' }}>Drop file or click to browse</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--txt-muted)' }}>One file per account</div>
                  </>
                )}
              </div>
            </div>

            {/* Card 2: Ticket Data */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ marginBottom: '0.75rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--txt)', marginBottom: '0.2rem' }}>
                  Ticket Data
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>
                  Upload Ticket_Data_&lt;name&gt;.xlsx — upserts volume/month and effort hrs per ticket type. Account must exist first.
                </div>
              </div>
              <div
                className={`drop-zone${ticketDragActive ? ' drop-zone-active' : ''}`}
                style={{ padding: '1.25rem 1rem', minHeight: '90px' }}
                onDragOver={ticketDrag.onDragOver}
                onDragLeave={ticketDrag.onDragLeave}
                onDrop={(e) => ticketDrag.onDrop(e, handleTicketDrop)}
                onClick={() => ticketFileRef.current?.click()}
              >
                <input ref={ticketFileRef} type="file" accept=".xlsx,.xls"
                  style={{ display: 'none' }}
                  onChange={(e) => handleTicketDrop(e.target.files)} />
                {ticketUploading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: '22px', height: '22px', border: '3px solid var(--border)', borderTop: '3px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                    <span style={{ color: 'var(--txt-muted)', fontSize: '0.8rem' }}>Uploading…</span>
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: '1.3rem', marginBottom: '0.25rem' }}>🎫</div>
                    <div style={{ fontWeight: 600, color: 'var(--txt)', fontSize: '0.82rem', marginBottom: '0.15rem' }}>Drop file or click to browse</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--txt-muted)' }}>One file per account</div>
                  </>
                )}
              </div>
            </div>

            {/* Card 3: Full Overview / Batch */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ marginBottom: '0.75rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--txt)', marginBottom: '0.2rem' }}>
                  Full Overview File
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>
                  Advanced — multi-sheet workbook exported from this app. Drop multiple files for batch import.
                </div>
              </div>
              {batchFiles.length > 0 ? (
                <div>
                  <div style={{ ...sectionTitle, marginBottom: '0.4rem' }}>Files queued ({batchFiles.length})</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.6rem', maxHeight: '130px', overflowY: 'auto' }}>
                    {batchFiles.map((item, idx) => (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'center', gap: '0.4rem',
                        padding: '0.25rem 0.5rem', borderRadius: '5px', fontSize: '0.72rem',
                        background: item.status === 'done' ? 'rgba(19,168,158,0.08)'
                          : item.status === 'error' ? 'rgba(239,68,68,0.08)'
                          : item.status === 'uploading' ? 'rgba(245,158,11,0.08)'
                          : 'var(--surface2)',
                        border: '1px solid var(--border)',
                      }}>
                        <span>{item.status === 'done' ? '✅' : item.status === 'error' ? '❌' : item.status === 'uploading' ? '⏳' : '📎'}</span>
                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--txt)' }}>{item.file.name}</span>
                        {item.result?.error && <span style={{ color: '#ef4444', maxWidth: '90px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.result.error}</span>}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button className="btn btn-teal" style={{ flex: 1, fontSize: '0.78rem' }}
                      onClick={runBatchImport}
                      disabled={batchRunning || batchFiles.every((f) => f.status !== 'pending')}>
                      {batchRunning ? 'Importing…' : `Import All (${batchFiles.filter(f => f.status === 'pending').length})`}
                    </button>
                    <button className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={clearBatch} disabled={batchRunning}>Clear</button>
                  </div>
                </div>
              ) : (
                <div
                  className={`drop-zone${dragActive ? ' drop-zone-active' : ''}`}
                  style={{ padding: '1.25rem 1rem', minHeight: '90px' }}
                  onDragOver={mainDrag.onDragOver}
                  onDragLeave={mainDrag.onDragLeave}
                  onDrop={(e) => mainDrag.onDrop(e, handleFileDrop)}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input ref={fileInputRef} type="file" accept=".xlsx,.xls" multiple
                    style={{ display: 'none' }}
                    onChange={(e) => handleFileDrop(e.target.files)} />
                  {uploading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ width: '22px', height: '22px', border: '3px solid var(--border)', borderTop: '3px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                      <span style={{ color: 'var(--txt-muted)', fontSize: '0.8rem' }}>Uploading…</span>
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: '1.3rem', marginBottom: '0.25rem' }}>📎</div>
                      <div style={{ fontWeight: 600, color: 'var(--txt)', fontSize: '0.82rem', marginBottom: '0.15rem' }}>Drop file(s) or click to browse</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--txt-muted)' }}>1 file → preview • Multiple → batch auto-import</div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Import History */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={sectionTitle}>Import History</div>
              <button className="btn btn-ghost" style={{ fontSize: '0.78rem' }} onClick={loadHistory}>↻ Refresh</button>
            </div>
            {importLoading ? (
              <LoadingSpinner message="Loading import history…" />
            ) : (
              <DataTable
                columns={importHistoryColumns}
                data={importHistory}
                emptyMessage="No imports yet — upload a file above"
              />
            )}
          </div>
        </div>
      )}

      )}

      {/* ════════════════════════════════════════════════════════
          EXPORT TAB
         ════════════════════════════════════════════════════════ */}
      {activeTab === 'Export' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '1.5rem', alignItems: 'start' }}>

            {/* Left: description + action */}
            <div>
              <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '1.5rem', marginBottom: '1rem' }}>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--txt)', marginBottom: '0.5rem' }}>
                  📥 Export Operations Data
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--txt-muted)', marginBottom: '1rem', lineHeight: 1.55 }}>
                  Generates a multi-sheet Excel workbook in the same format as the import file, so it can be re-imported without modification. Includes Summary, Activity Matrix, Resource Roster, Cloud Estate, and Automation Catalogue sheets.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1.25rem' }}>
                  {[
                    ['Sheet 1', 'Summary — account KPIs and FTE totals (customer-side excluded)'],
                    ['Sheet 2', 'Activity Matrix — scope coverage per account'],
                    ['Sheet 3', 'Resource Roster — all resources with band and allocation'],
                    ['Sheet 4', 'Cloud Estate — resource counts (ECS tracked separately from VMs)'],
                    ['Sheet 5', 'Automation Catalogue — automations with status and applicability'],
                  ].map(([label, desc]) => (
                    <div key={label} style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem' }}>
                      <span style={{ color: 'var(--teal)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{label}</span>
                      <span style={{ color: 'var(--txt-muted)' }}>{desc}</span>
                    </div>
                  ))}
                </div>

                <button
                  className="btn btn-teal"
                  style={{ fontSize: '0.9rem', padding: '0.6rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                  onClick={handleExport}
                  disabled={exporting}
                >
                  {exporting ? (
                    <>
                      <span style={{ display: 'inline-block', width: '14px', height: '14px', border: '2px solid var(--border-med)', borderTop: '2px solid var(--teal)', borderRadius: '50%', animation: 'spin 0.75s linear infinite' }} />
                      Generating…
                    </>
                  ) : (
                    <>⬇ Download Excel Export</>
                  )}
                </button>
                {selectedExportIds.length > 0 && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--txt-muted)', marginTop: '0.5rem' }}>
                    Exporting {selectedExportIds.length} selected account{selectedExportIds.length !== 1 ? 's' : ''}
                  </p>
                )}
                {selectedExportIds.length === 0 && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--txt-muted)', marginTop: '0.5rem' }}>
                    All accounts will be exported (select specific accounts in the panel →)
                  </p>
                )}
              </div>
            </div>

            {/* Right: account filter */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '1.25rem' }}>
              <div style={{ ...sectionTitle, marginBottom: '0.5rem' }}>Filter by Account</div>
              <p style={{ fontSize: '0.75rem', color: 'var(--txt-muted)', marginBottom: '0.75rem' }}>
                Leave all unchecked to export everything.
              </p>
              {exportAccountsLoading ? (
                <LoadingSpinner message="Loading…" />
              ) : exportAccounts.length === 0 ? (
                <p style={{ fontSize: '0.78rem', color: 'var(--txt-faint)' }}>No accounts found.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {exportAccounts.map((acct) => {
                    const checked = selectedExportIds.includes(acct.id)
                    return (
                      <label key={acct.id} style={{
                        display: 'flex', alignItems: 'center', gap: '0.6rem',
                        cursor: 'pointer', padding: '0.4rem 0.6rem',
                        borderRadius: '6px', fontSize: '0.84rem',
                        background: checked ? 'rgba(19,168,158,0.08)' : 'transparent',
                        border: `1px solid ${checked ? 'rgba(19,168,158,0.3)' : 'transparent'}`,
                        transition: 'background 0.15s, border-color 0.15s',
                      }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExportAccount(acct.id)}
                          style={{ accentColor: 'var(--teal)' }}
                        />
                        <span style={{ color: 'var(--txt)', flex: 1 }}>{acct.name}</span>
                        <span className={`badge ${acct.status === 'Active' ? 'badge-live' : 'badge-retired'}`}
                          style={{ fontSize: '0.65rem' }}>
                          {acct.status}
                        </span>
                      </label>
                    )
                  })}
                  {selectedExportIds.length > 0 && (
                    <button className="btn btn-ghost" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}
                      onClick={() => setSelectedExportIds([])}>
                      Clear selection
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          MODALS
         ════════════════════════════════════════════════════════ */}

      {/* Overview import preview */}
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
            {previewData.accounts_found?.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
                <span>{previewData.accounts_found.length} account{previewData.accounts_found.length !== 1 ? 's' : ''} detected:&nbsp;
                  <strong>{previewData.accounts_found.join(', ')}</strong>
                </span>
              </div>
            )}
            {[
              ['Activities', previewData.activities_total],
              ['Resources', previewData.resources_total],
              ['Cloud estate rows', previewData.cloud_estate_rows],
              ['Automations', previewData.automations_total],
              ['Ticket data rows', previewData.ticket_data_rows],
            ].filter(([, v]) => v).map(([label, v]) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                <span>{v} {label}</span>
              </div>
            ))}
            {previewData.warnings?.map((w, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--amber)' }}>
                <span>⚠</span><span>{w}</span>
              </div>
            ))}
            <div className="divider" />
            <p style={{ fontSize: '0.78rem', color: 'var(--txt-faint)' }}>
              Review above, then confirm to write to the database. All rows are upserted — existing data for these accounts will be updated.
            </p>
          </div>
        )}
      </Modal>

      {/* Per-account import preview */}
      <Modal
        isOpen={acctPreviewOpen}
        onClose={() => { setAcctPreviewOpen(false); setAcctPreviewData(null) }}
        title="Account Import Preview"
        width="520px"
        footer={
          <>
            <button className="btn" onClick={() => { setAcctPreviewOpen(false); setAcctPreviewData(null) }}>Cancel</button>
            <button className="btn btn-teal" onClick={handleConfirmAcctImport} disabled={acctConfirming || !acctPreviewData?.can_commit}>
              {acctConfirming ? 'Importing…' : 'Confirm Import'}
            </button>
          </>
        }
      >
        {acctPreviewData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {acctPreviewData.accounts_found?.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
                <span>Account detected: <strong>{acctPreviewData.accounts_found.join(', ')}</strong></span>
              </div>
            )}
            {[
              ['Activities', acctPreviewData.activities_total],
              ['Resources', acctPreviewData.resources_total],
              ['Cloud estate rows', acctPreviewData.cloud_estate_rows],
              ['Ticket data rows', acctPreviewData.ticket_data_rows],
            ].filter(([, v]) => v).map(([label, v]) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                <span>{v} {label}</span>
              </div>
            ))}
            {acctPreviewData.warnings?.filter(w => !w.startsWith('Detected simple')).map((w, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--amber)' }}>
                <span>⚠</span><span>{w}</span>
              </div>
            ))}
            <div className="divider" />
            <p style={{ fontSize: '0.78rem', color: 'var(--txt-faint)' }}>
              All rows are upserted — existing data for this account will be updated.
            </p>
          </div>
        )}
      </Modal>

      {/* Ticket data preview */}
      <Modal
        isOpen={ticketPreviewOpen}
        onClose={() => { setTicketPreviewOpen(false); setTicketPreviewData(null) }}
        title="Ticket Data Import Preview"
        width="500px"
        footer={
          <>
            <button className="btn" onClick={() => { setTicketPreviewOpen(false); setTicketPreviewData(null) }}>Cancel</button>
            <button className="btn btn-teal" onClick={handleConfirmTicketImport} disabled={ticketConfirming || !ticketPreviewData?.can_commit}>
              {ticketConfirming ? 'Importing…' : 'Confirm Import'}
            </button>
          </>
        }
      >
        {ticketPreviewData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {ticketPreviewData.accounts_found?.length > 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
                <span>Accounts detected: <strong>{ticketPreviewData.accounts_found.join(', ')}</strong></span>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: 'var(--amber)' }}>
                <span>⚠</span><span>No account columns detected — check the file format.</span>
              </div>
            )}
            {ticketPreviewData.ticket_data_rows > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--teal)', fontWeight: 700 }}>•</span>
                <span>{ticketPreviewData.ticket_data_rows} ticket data rows will be upserted</span>
              </div>
            )}
            {ticketPreviewData.warnings?.map((w, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--amber)' }}>
                <span>⚠</span><span>{w}</span>
              </div>
            ))}
            {!ticketPreviewData.can_commit && (
              <div style={{ fontSize: '0.82rem', color: 'var(--red, #ef4444)', padding: '0.5rem', background: 'rgba(239,68,68,0.08)', borderRadius: '6px' }}>
                Nothing to import — check the file format matches the template.
              </div>
            )}
            <div className="divider" />
            <p style={{ fontSize: '0.78rem', color: 'var(--txt-faint)' }}>
              Accounts must already exist in the DB (import the operations overview first). Ticket data rows will be upserted — existing entries for these accounts will be overwritten.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
