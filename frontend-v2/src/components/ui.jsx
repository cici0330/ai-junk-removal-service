import { Link, useNavigate } from 'react-router-dom'
import { getAccount, isStaff, logout } from '../lib/api'

const STATUS_COPY = {
  quoted: { label: 'Quoted', emoji: '💬' },
  scheduled: { label: 'Scheduled', emoji: '📅' },
  accepted: { label: 'Accepted', emoji: '✅' },
  declined: { label: 'Declined', emoji: '↩️' },
}

export function StatusPill({ status }) {
  const meta = STATUS_COPY[status] || { label: status, emoji: '•' }
  return (
    <span className={`pill pill-${status}`}>
      <span aria-hidden="true">{meta.emoji}</span>
      {meta.label}
    </span>
  )
}

export function Alert({ kind = 'error', children }) {
  if (!children) return null
  return <div className={`alert alert-${kind}`}>{children}</div>
}

export function Shell({ children, staffArea = false }) {
  const navigate = useNavigate()
  const account = getAccount()
  const staff = isStaff()

  function signOut() {
    logout()
    navigate(staffArea ? '/staff/login' : '/')
  }

  return (
    <div className="shell">
      <header className="topbar">
        <Link className="brand" to={staffArea ? '/staff' : '/'}>
          <span className="brand-mark" aria-hidden="true">
            🚛
          </span>
          BayHaul
          {staffArea && <span className="muted" style={{ fontWeight: 500 }}>&nbsp;Dispatch</span>}
        </Link>
        <div className="topbar-actions">
          {account ? (
            <>
              <span className="who">{account.username}</span>
              {!staffArea && (
                <Link className="btn btn-soft" to="/requests">
                  My requests
                </Link>
              )}
              {staff && !staffArea && (
                <Link className="btn btn-ghost" to="/staff">
                  Dispatch
                </Link>
              )}
              <button className="btn btn-ghost" onClick={signOut}>
                Sign out
              </button>
            </>
          ) : (
            <Link className="btn btn-primary" to="/login">
              Sign in
            </Link>
          )}
        </div>
      </header>
      {children}
      <footer className="footer">
        BayHaul Junk Removal · 1400 Fairway Drive, San Leandro, CA 94577 · Mon–Fri 10am–7pm PT
      </footer>
    </div>
  )
}

export function formatDate(value) {
  if (!value) return '—'
  const [y, m, d] = value.split('-')
  const date = new Date(Number(y), Number(m) - 1, Number(d))
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatSlot(slot) {
  if (!slot) return '—'
  const [from, to] = slot.split('-')
  const hour = (h) => {
    const n = Number(h)
    return n >= 10 && n <= 11 ? `${n}am` : `${n}pm`
  }
  return `${hour(from)}–${hour(to)}`
}
