import React from 'react'

const styles = {
  spinner: {
    display: 'inline-block',
    width: '28px',
    height: '28px',
    border: '3px solid var(--border)',
    borderTop: '3px solid var(--teal)',
    borderRadius: '50%',
    animation: 'spin 0.75s linear infinite'
  }
}

export default function LoadingSpinner({ size = 28, message }) {
  return (
    <div className="loading-overlay">
      <div
        style={{
          ...styles.spinner,
          width: size,
          height: size
        }}
      />
      {message && <p style={{ color: 'var(--txt-muted)', fontSize: '0.82rem' }}>{message}</p>}
    </div>
  )
}
