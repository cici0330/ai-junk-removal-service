import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Shell, StatusPill, formatDate, formatSlot } from '../components/ui'
import { decideRequest, getRequest } from '../lib/api'

export default function StaffRequestDetail() {
  const { id } = useParams()
  const [request, setRequest] = useState(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  async function refresh() {
    try {
      setRequest(await getRequest(id))
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function decide(decision) {
    setError('')
    setBusy(decision)
    try {
      await decideRequest({ requestId: Number(id), decision, staffNote: note.trim() })
      setNote('')
      await refresh()
    } catch (err) {
      setError(err.message)
    }
    setBusy('')
  }

  if (!request) {
    return (
      <Shell staffArea>
        <div className="page page-narrow">
          <Alert>{error}</Alert>
          {!error && <p className="muted">Loading…</p>}
        </div>
      </Shell>
    )
  }

  const decidable = request.status === 'scheduled'

  return (
    <Shell staffArea>
      <div className="page page-narrow">
        <Link className="muted" to="/staff" style={{ fontSize: 14 }}>
          ← Dispatch queue
        </Link>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="muted" style={{ fontSize: 13 }}>
                Request #{request.id} · quoted at
              </div>
              <div className="price">
                {request.price_usd != null ? `$${request.price_usd}` : '—'}
              </div>
            </div>
            <StatusPill status={request.status} />
          </div>

          <div className="stat-row">
            <div className="stat">
              <div className="stat-label">Customer</div>
              <div className="stat-value">{request.customer?.username}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Phone</div>
              <div className="stat-value">{request.customer?.fz_phone_number || 'not given'}</div>
            </div>
          </div>

          <div className="stat-row">
            <div className="stat">
              <div className="stat-label">Pickup window</div>
              <div className="stat-value">
                {formatDate(request.pickup_date)}, {formatSlot(request.time_slot)}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Drive from yard</div>
              <div className="stat-value">
                {request.driving_distance_miles ?? '—'} mi ·{' '}
                {request.driving_duration_minutes ?? '—'} min
              </div>
            </div>
          </div>

          {request.pickup_address && (
            <p className="muted" style={{ marginTop: 14, fontSize: 14 }}>
              📍 {request.pickup_address}
            </p>
          )}

          {request.photo?.url && (
            <img
              src={request.photo.url}
              alt="Customer's load"
              style={{ width: '100%', borderRadius: 16, marginTop: 20, display: 'block' }}
            />
          )}

          {request.description && (
            <p style={{ marginTop: 18, lineHeight: 1.65 }}>{request.description}</p>
          )}

          {request.detected_items && (
            <>
              <div className="section-title" style={{ marginTop: 22, marginBottom: 8 }}>
                AI item breakdown
              </div>
              <div className="items-list">{request.detected_items}</div>
            </>
          )}

          {request.staff_note && (
            <div className="note">
              <strong>Last note sent:</strong>
              <br />
              {request.staff_note}
            </div>
          )}
        </div>

        <div className="card">
          <Alert>{error}</Alert>

          {decidable ? (
            <>
              <h3 style={{ fontSize: 19, marginBottom: 14 }}>Take this job? 🧢</h3>
              <div className="field">
                <label htmlFor="note">Note for the customer (optional)</label>
                <textarea
                  id="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Truck is booked that afternoon — try a morning window and we'll take it."
                  style={{ minHeight: 90 }}
                />
                <p className="hint">A declined request keeps this note visible to the customer.</p>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
                <button
                  className="btn btn-primary btn-lg"
                  style={{ flex: 1 }}
                  disabled={!!busy}
                  onClick={() => decide('accept')}
                >
                  {busy === 'accept' ? <span className="spinner" /> : 'Accept job'}
                </button>
                <button
                  className="btn btn-danger btn-lg"
                  style={{ flex: 1 }}
                  disabled={!!busy}
                  onClick={() => decide('decline')}
                >
                  {busy === 'decline' ? <span className="spinner" /> : 'Decline'}
                </button>
              </div>
            </>
          ) : (
            <p className="muted" style={{ margin: 0, lineHeight: 1.65 }}>
              {request.status === 'quoted'
                ? 'The customer has a price but has not picked a pickup window yet — nothing to decide.'
                : `This request is already ${request.status}. It only comes back to dispatch if the customer rebooks.`}
            </p>
          )}
        </div>
      </div>
    </Shell>
  )
}
