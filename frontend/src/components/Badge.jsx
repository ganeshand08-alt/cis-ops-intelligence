import React from 'react'

const TYPE_CLASS = {
  live:        'badge-live',
  build:       'badge-build',
  planned:     'badge-planned',
  retired:     'badge-retired',
  ai:          'badge-ai',
  infracode:   'badge-infracode',
  clientmade:  'badge-clientmade'
}

export default function Badge({ type, label, children }) {
  const typeKey = (type || '').toLowerCase().replace(/\s+/g, '')
  const cls = TYPE_CLASS[typeKey] || ''
  return (
    <span className={`badge ${cls}`}>
      {label || children}
    </span>
  )
}
