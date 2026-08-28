import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Shell, StatusPill, formatDate, formatSlot } from '../components/ui'
import { listMyRequests } from '../lib/api'

export default function MyRequests() {
  const [requests, setRequests] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const rows = await listMyRequests()
        if (alive) setRequests(rows)
      } catch (err) {
        if (alive) setError(err.message)
      }
    }
    load()
    // The staff decision lands on the row asynchronously, so keep the list fresh.
    const timer = setInterval(load, 6000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  return (
    <Shell>
      <div className="page">
        <div className="row-between" style={{ marginBottom: 22 }}>
          <h1 style={{ fontSize: 30 }}>Your pickups</h1>
          <Link className="btn btn-primary" to="/new">
            + New request
          </Link>
        </div>

        <Alert>{error}</Alert>

        {requests === null && <p className="muted">Loading…</p>}

        {requests?.length === 0 && (
          <div className="empty card">
            <span className="empty-emoji" aria-hidden="true">🧹</span>
            <h3 style={{ marginBottom: 8 }}>Nothing hauled yet</h3>
            <p style={{ lineHeight: 1.65, marginBottom: 20 }}>
              Send us a photo of whatever is taking up space and we&apos;ll price it in about a
              minute.
            </p>
            <Link className="btn btn-primary" to="/new">
              Get my first price
            </Link>
          </div>
        )}

        {requests?.map((request) => (
          <Link className="card card-link" to={`/requests/${request.id}`} key={request.id}>
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
                {request.photo?.url && (
                  <img className="thumb" src={request.photo.url} alt="" />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>
                    {request.price_usd != null ? `$${request.price_usd} estimate` : 'Pricing…'}
                  </div>
                  <div className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>
                    {request.description || 'No description added'}
                  </div>
                  {request.pickup_date && (
                    <div className="muted" style={{ fontSize: 13.5, marginTop: 8 }}>
                      📅 {formatDate(request.pickup_date)} · {formatSlot(request.time_slot)} ·{' '}
                      {request.pickup_address}
                    </div>
                  )}
                </div>
              </div>
              <StatusPill status={request.status} />
            </div>
          </Link>
        ))}
      </div>
    </Shell>
  )
}
