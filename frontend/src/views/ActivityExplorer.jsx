import React, { useEffect, useState, useMemo } from 'react'
import { getActivities, getAccounts, updateActivityScope } from '../api/client.js'
import useStore from '../store/useStore.js'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

const COMPLEXITY_COLORS = {
  L1:  'var(--green)',
  L2:  'var(--coral)',
  L3:  'var(--amber)',
  SME: 'var(--red)'
}

export default function ActivityExplorer() {
  const { showToast } = useToast()
  const editMode = useStore((s) => s.editMode)

  const [activities, setActivities] = useState([])
  const [accounts,   setAccounts]   = useState([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState(null)

  const [filterCategory,   setFilterCategory]   = useState('')
  const [filterComplexity, setFilterComplexity] = useState('')
  const [filterAccount,    setFilterAccount]    = useState('')
  const [searchText,       setSearchText]       = useState('')
  const [toggling,         setToggling]         = useState({})

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [actRes, accRes] = await Promise.all([getActivities(), getAccounts()])
      setActivities(actRes.data || [])
      setAccounts(accRes.data || [])
    } catch (err) {
      setError(err.message)
      showToast(`Failed to load activities: ${err.message}`, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const categories  = useMemo(() => [...new Set(activities.map((a) => a.category_name).filter(Boolean))], [activities])
  const complexities = ['L1', 'L2', 'L3', 'SME']

  const filtered = useMemo(() => {
    return activities.filter((act) => {
      if (filterCategory   && act.category_name !== filterCategory)   return false
      if (filterComplexity && act.complexity  !== filterComplexity) return false
      if (filterAccount) {
        const inScope = act.account_scopes?.some(
          (s) => s.account_id === filterAccount && s.in_scope
        )
        if (!inScope) return false
      }
      if (searchText) {
        const q = searchText.toLowerCase()
        if (
          !act.name?.toLowerCase().includes(q) &&
          !act.activity_id?.toLowerCase().includes(q)
        ) return false
      }
      return true
    })
  }, [activities, filterCategory, filterComplexity, filterAccount, searchText])

  const getScopeForAccount = (activity, accountId) => {
    const scope = activity.account_scopes?.find((s) => s.account_id === accountId)
    return scope?.in_scope ?? false
  }

  const handleToggle = async (activityId, accountId, currentValue) => {
    const key = `${activityId}-${accountId}`
    if (toggling[key]) return
    setToggling((t) => ({ ...t, [key]: true }))
    const newValue = !currentValue
    // Optimistic update
    setActivities((prev) =>
      prev.map((act) => {
        if (act.id !== activityId) return act
        const scopes = act.account_scopes ? [...act.account_scopes] : []
        const idx = scopes.findIndex((s) => s.account_id === accountId)
        if (idx >= 0) {
          scopes[idx] = { ...scopes[idx], in_scope: newValue }
        } else {
          scopes.push({ account_id: accountId, in_scope: newValue })
        }
        return { ...act, account_scopes: scopes }
      })
    )
    try {
      await updateActivityScope(activityId, accountId, newValue)
    } catch (err) {
      // Revert
      setActivities((prev) =>
        prev.map((act) => {
          if (act.id !== activityId) return act
          const scopes = act.account_scopes ? [...act.account_scopes] : []
          const idx = scopes.findIndex((s) => s.account_id === accountId)
          if (idx >= 0) scopes[idx] = { ...scopes[idx], in_scope: currentValue }
          return { ...act, account_scopes: scopes }
        })
      )
      showToast(`Failed to update scope: ${err.message}`, 'error')
    } finally {
      setToggling((t) => { const n = { ...t }; delete n[key]; return n })
    }
  }

  const coverageCount = (act) =>
    act.account_scopes?.filter((s) => s.in_scope).length || 0

  return (
    <div className="view animate-fade-in">
      <div className="hero-glass p-6 mb-2">
        <div className="orb-coral absolute w-72 h-72 -top-20 -right-12 opacity-50" />
        <div className="orb-amber absolute w-52 h-52 -bottom-16 left-8 opacity-40" />
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl glass-coral flex items-center justify-center text-2xl">⚡</div>
          <div>
            <h1 className="gradient-text text-3xl font-bold leading-tight">Activity Explorer</h1>
            <p style={{ color: 'var(--txt-muted)' }} className="text-sm mt-1">Browse and manage activities across all accounts</p>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner message="Loading activities…" />
      ) : error ? (
        <div className="error-state">
          <span className="error-icon">⚠</span>
          <p>{error}</p>
          <button className="btn btn-teal" onClick={load}>Retry</button>
        </div>
      ) : (
        <>
          <div className="filter-bar">
            <input
              className="search-input"
              type="text"
              placeholder="Search activities…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <select
              className="filter-select"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              className="filter-select"
              value={filterComplexity}
              onChange={(e) => setFilterComplexity(e.target.value)}
            >
              <option value="">All Complexity</option>
              {complexities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              className="filter-select"
              value={filterAccount}
              onChange={(e) => setFilterAccount(e.target.value)}
            >
              <option value="">All Accounts</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
              {filtered.length} of {activities.length} activities
            </span>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '90px' }}>ID</th>
                  <th style={{ width: '130px' }}>Category</th>
                  <th>Activity</th>
                  <th style={{ width: '100px' }}>Complexity</th>
                  {accounts.map((acc) => (
                    <th key={acc.id} style={{ width: '80px', textAlign: 'center' }}>
                      {acc.short_name || acc.name}
                    </th>
                  ))}
                  <th style={{ width: '80px', textAlign: 'center' }}>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5 + accounts.length} className="table-empty">
                      No activities match the current filters
                    </td>
                  </tr>
                ) : (
                  filtered.map((act) => (
                    <tr key={act.id}>
                      <td>
                        <code style={{ fontSize: '0.72rem', color: 'var(--txt-muted)' }}>
                          {act.activity_id || act.id}
                        </code>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.78rem', color: 'var(--txt-muted)' }}>
                          { act.category_name || '—'}
                        </span>
                      </td>
                      <td style={{ fontWeight: 500 }}>
                        { act.name || '—'}
                        {act.description && (
                          <p style={{ fontSize: '0.72rem', color: 'var(--txt-faint)', marginTop: '2px' }}>
                            {act.description}
                          </p>
                        )}
                      </td>
                      <td>
                        <span style={{
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: COMPLEXITY_COLORS[act.complexity] || 'var(--txt-muted)'
                        }}>
                          {act.complexity || '—'}
                        </span>
                      </td>
                      {accounts.map((acc) => {
                        const inScope = getScopeForAccount(act, acc.id)
                        const key = `${act.id}-${acc.id}`
                        return (
                          <td key={acc.id} style={{ textAlign: 'center' }}>
                            {editMode ? (
                              <button
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: toggling[key] ? 'wait' : 'pointer',
                                  padding: '2px',
                                  opacity: toggling[key] ? 0.5 : 1
                                }}
                                onClick={() => handleToggle(act.id, acc.id, inScope)}
                                title={inScope ? 'Click to remove from scope' : 'Click to add to scope'}
                              >
                                <span className={`tick ${inScope ? 'tick-yes' : 'tick-no'}`}>
                                  {inScope ? '✓' : '·'}
                                </span>
                              </button>
                            ) : (
                              <span className={`tick ${inScope ? 'tick-yes' : 'tick-no'}`}>
                                {inScope ? '✓' : '·'}
                              </span>
                            )}
                          </td>
                        )
                      })}
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          color: coverageCount(act) > 0 ? 'var(--coral)' : 'var(--txt-faint)'
                        }}>
                          {coverageCount(act)}/{accounts.length}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
