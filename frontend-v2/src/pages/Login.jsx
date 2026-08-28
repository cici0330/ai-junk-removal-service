import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Shell } from '../components/ui'
import { authenticate, isStaff } from '../lib/api'

export default function Login({ staffMode = false }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState('signin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const registering = mode === 'register' && !staffMode

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await authenticate(username.trim(), password, registering)
      if (staffMode) {
        if (!isStaff()) {
          setError('That account is not on the BayHaul crew.')
          setBusy(false)
          return
        }
        navigate('/staff')
      } else {
        navigate('/requests')
      }
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Shell staffArea={staffMode}>
      <div className="page page-narrow">
        <div style={{ textAlign: 'center', marginBottom: 26 }}>
          <div style={{ fontSize: 40 }} aria-hidden="true">
            {staffMode ? '🧢' : '🚛'}
          </div>
          <h1 style={{ fontSize: 30, marginTop: 10 }}>
            {staffMode ? 'Dispatch sign-in' : registering ? 'Create your account' : 'Welcome back'}
          </h1>
          <p className="muted" style={{ marginTop: 10, lineHeight: 1.6 }}>
            {staffMode
              ? 'For BayHaul staff only. Customers can book from the home page.'
              : registering
                ? 'One account keeps all your pickups and quotes in one place.'
                : 'Sign in to see your quotes and pickup windows.'}
          </p>
        </div>

        <form className="card" onSubmit={onSubmit}>
          <Alert>{error}</Alert>

          <div className="field">
            <label htmlFor="username">{staffMode ? 'Staff email' : 'Username or email'}</label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={staffMode ? 'hello@momen.app' : 'jamie.oakland'}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={registering ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 22 }} disabled={busy}>
            {busy ? <span className="spinner" /> : registering ? 'Create account' : 'Sign in'}
          </button>

          {!staffMode && (
            <p className="hint" style={{ textAlign: 'center', marginTop: 16 }}>
              {registering ? 'Already have an account?' : 'New to BayHaul?'}{' '}
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '2px 6px', fontSize: 13, color: 'var(--leaf-deep)' }}
                onClick={() => {
                  setMode(registering ? 'signin' : 'register')
                  setError('')
                }}
              >
                {registering ? 'Sign in' : 'Create one'}
              </button>
            </p>
          )}
        </form>

        {!staffMode && (
          <p className="muted" style={{ textAlign: 'center', marginTop: 22, fontSize: 13.5 }}>
            <Link to="/">← Back to home</Link>
          </p>
        )}
      </div>
    </Shell>
  )
}
