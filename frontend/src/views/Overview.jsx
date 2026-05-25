import React, { useEffect, useState } from 'react'
import { getAccounts, getActivities } from '../api/client.js'
import useStore from '../store/useStore.js'
import KpiCard from '../components/KpiCard.jsx'
import DataTable from '../components/DataTable.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useToast } from '../components/Toast.jsx'

const ACCOUNT_COLUMNS = [
  { key: 'name',           label: 'Account',        sortable: true  },
  { key: 'industry',       label: 'Industry',       sortable: true  },
  { key: 'region',         label: 'Region',         sortable: true  },
  { key: 'fte_count',      label: 'FTE',            sortable: true, align: 'right' },
  { key: 'activities',     label: 'Activities',     sortable: true, align: 'right' },
  { key: 'automations',    label: 'Automations',    sortable: true, align: 'right' },
  {
    key: 'contract_value',
    label: 'Contract Value',
    sortable: true,
    align: 'right',
    render: (v) => v != null ? '$' + Number(v).toLocaleString() : '—'
  }
]

export default function Overview() {
  const { showToast } = useToast()
  const setAccounts   = useStore((s) => s.setAccounts)
  const setSelected   = useStore((s) => s.setSelectedAccount)
  const selectedId    = useStore((s) => s.selectedAccountId)

  const [loading,     setLoading]     = useState(true)
  const [error,       setError]       = useState(null)
  const [summaries,   setSummaries]   = useState([])
  const [totalUnique, setTotalUnique] = useState(0)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [accRes, actRes] = await Promise.all([getAccounts(), getActivities()])
      const accounts = accRes.data || []
      setAccounts(accounts)
      setSummaries(accounts)
      setTotalUnique((actRes.data || []).length)
    } catch (err) {
      setError(err.message)
      showToast('Failed to load accounts: ' + err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const totalFTE        = summaries.reduce((s, a) => s + (a.fte_count       || 0), 0)
  const totalResources  = summaries.reduce((s, a) => s + (a.cloud_resources || 0), 0)
  const liveAutomations = summaries.reduce((s, a) => s + (a.automations     || 0), 0)

  const accountsWithScope = summaries.filter((a) => a.activities > 0)
  const avgScopePct = accountsWithScope.length > 0 && totalUnique > 0
    ? Math.round(accountsWithScope.reduce((s, a) => s + a.activities, 0) / accountsWithScope.length / totalUnique * 100)
    : 0

  return (
    React.createElement('div', { className: 'view animate-fade-in' },
      React.createElement('div', { className: 'view-header' },
        React.createElement('h1', null, 'Practice Overview'),
        React.createElement('p', null, 'High-level summary across all CIS accounts')
      ),
      loading
        ? React.createElement(LoadingSpinner, { message: 'Loading practice data...' })
        : error
          ? React.createElement('div', { className: 'error-state' },
              React.createElement('span', { className: 'error-icon' }, '!'),
              React.createElement('p', null, error),
              React.createElement('button', { className: 'btn btn-teal', onClick: load }, 'Retry')
            )
          : React.createElement(React.Fragment, null,
              React.createElement('div', { className: 'kpi-grid', style: { marginBottom: '1.5rem' } },
                React.createElement(KpiCard, { label: 'Total FTE', value: totalFTE.toFixed(1), subValue: 'across ' + summaries.length + ' accounts', accentColor: 'var(--teal)' }),
                React.createElement(KpiCard, { label: 'Activities', value: totalUnique, subValue: avgScopePct + '% avg scope coverage', accentColor: 'var(--amber)' }),
                React.createElement(KpiCard, { label: 'Cloud Resources', value: totalResources.toLocaleString(), subValue: 'managed assets', accentColor: 'var(--purple)' }),
                React.createElement(KpiCard, { label: 'Automations Live', value: liveAutomations, subValue: 'deployed automations', accentColor: 'var(--green)' })
              ),
              summaries.length > 0 && React.createElement('div', { style: { marginBottom: '1.25rem' } },
                React.createElement('p', { style: { fontSize: '0.75rem', color: 'var(--txt-muted)', marginBottom: '0.5rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' } }, 'Filter by Account'),
                React.createElement('div', { className: 'chip-row' },
                  React.createElement('span', { className: 'chip ' + (!selectedId ? 'active' : ''), onClick: () => setSelected(null) }, 'All Accounts'),
                  summaries.map((acc) =>
                    React.createElement('span', { key: acc.id, className: 'chip ' + (selectedId === acc.id ? 'active' : ''), onClick: () => setSelected(acc.id === selectedId ? null : acc.id) }, acc.name)
                  )
                )
              ),
              React.createElement('div', { className: 'card', style: { padding: '0' } },
                React.createElement('div', { className: 'section-header', style: { padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)', marginBottom: 0 } },
                  React.createElement('span', { className: 'section-title' }, 'Account Summary'),
                  React.createElement('span', { style: { fontSize: '0.78rem', color: 'var(--txt-muted)' } }, summaries.length + ' account' + (summaries.length !== 1 ? 's' : ''))
                ),
                React.createElement(DataTable, {
                  columns: ACCOUNT_COLUMNS,
                  data: selectedId ? summaries.filter((a) => a.id === selectedId) : summaries,
                  onRowClick: (row) => setSelected(row.id === selectedId ? null : row.id),
                  emptyMessage: 'No accounts found. Import an Excel file to get started.'
                })
              )
            )
    )
  )
}
