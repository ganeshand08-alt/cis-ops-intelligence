import React from 'react'

const variants = {
  // teal remapped to coral for Ember Pro theme
  teal:       'bg-[rgba(224,112,85,0.15)] text-[#F08872] border border-[rgba(224,112,85,0.25)]',
  coral:      'bg-[rgba(224,112,85,0.15)] text-[#F08872] border border-[rgba(224,112,85,0.25)]',
  amber:      'bg-[rgba(200,137,60,0.15)] text-[#DCA563] border border-[rgba(200,137,60,0.25)]',
  green:      'bg-[rgba(82,212,138,0.14)] text-[#52d48a] border border-[rgba(82,212,138,0.22)]',
  red:        'bg-[rgba(224,87,87,0.14)] text-[#e05757] border border-[rgba(224,87,87,0.22)]',
  blue:       'bg-[rgba(91,143,224,0.14)] text-[#5b8fe0] border border-[rgba(91,143,224,0.22)]',
  purple:     'bg-[rgba(181,79,58,0.14)] text-[#D46A52] border border-[rgba(181,79,58,0.22)]',
  gray:       'bg-[rgba(255,248,244,0.08)] text-[rgba(245,237,232,0.62)] border border-[rgba(255,248,244,0.12)]',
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
