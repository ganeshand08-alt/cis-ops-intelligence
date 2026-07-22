import React from 'react'

const variants = {
  // Calm Ops — green primary, red reserved for danger, amber warning
  teal:       'bg-[rgba(31,122,69,0.10)] text-[#1F7A45] border border-[rgba(31,122,69,0.22)]',
  coral:      'bg-[rgba(31,122,69,0.10)] text-[#1F7A45] border border-[rgba(31,122,69,0.22)]',
  amber:      'bg-[rgba(178,107,0,0.12)] text-[#8A5B00] border border-[rgba(178,107,0,0.25)]',
  green:      'bg-[rgba(31,122,69,0.10)] text-[#1F7A45] border border-[rgba(31,122,69,0.22)]',
  red:        'bg-[rgba(220,76,62,0.10)] text-[#C53D30] border border-[rgba(220,76,62,0.22)]',
  blue:       'bg-[rgba(63,134,196,0.10)] text-[#2C6691] border border-[rgba(63,134,196,0.22)]',
  purple:     'bg-[rgba(130,87,196,0.12)] text-[#6D28D9] border border-[rgba(130,87,196,0.22)]',
  gray:       'bg-[rgba(22,24,29,0.06)] text-[#5A6170] border border-[rgba(22,24,29,0.10)]',
}

// Fallback map for legacy CSS class names used elsewhere in the app
const TYPE_CLASS = {
  live:        'badge-live',
  build:       'badge-build',
  planned:     'badge-planned',
  retired:     'badge-retired',
  ai:          'badge-ai',
  infracode:   'badge-infracode',
  clientmade:  'badge-clientmade',
  teambuilt:   'badge-teambuilt',
}

export default function Badge({ type, variant, label, children }) {
  const key = (type || variant || '').toLowerCase().replace(/[\s-]+/g, '')

  // Prefer Tailwind variant classes (Ember Pro)
  const tailwindCls = variants[key]
  if (tailwindCls) {
    return (
      <span className={`inline-flex items-center gap-1 text-[0.7rem] font-semibold px-[0.55rem] py-[0.18rem] rounded-full ${tailwindCls}`}>
        {label || children}
      </span>
    )
  }

  // Fallback to legacy CSS badge classes
  const legacyCls = TYPE_CLASS[key] || ''
  return (
    <span className={`badge ${legacyCls}`}>
      {label || children}
    </span>
  )
}
