import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Shell, StatusPill, formatDate, formatSlot } from '../components/ui'
import { listAllRequests } from '../lib/api'

const FILTERS = [
  { key: 'scheduled', label: 'Needs a decision', emoji: '📥' },
  { key: 'accepted', label: 'Accepted', emoji: '✅' },
  { key: 'declined', label: 'Declined', emoji: '↩️' },
  { key: 'quoted', label: 'Quoted only', emoji: '💬' },
  { key: 'all', label: 'Everything', emoji: '🗂️' },
]

export default function StaffBoard() {
  const [requests, setRequests] = useState(null)
  const [filter, setFilter] = useState('scheduled')
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const rows = await listAllRequests()
        if (alive) setRequests(rows)
      } catch (err) {
        if (alive) setError(err.message)
      }
    }
    load()
    const timer = setInterval(load, 6000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  const visible = useMemo(() => {
    if (!requests) return null
    return filter === 'all' ? requests : requests.filter((r) => r.status === filter)
  }, [requests, filter])

  const counts = useMemo(() => {
    const map = {}
    for (const request of requests || []) map[request.status] = (map[request.status] || 0) + 1
    map.all = requests?.length || 0
    return map
  }, [requests])

  return (
    <Shell staffArea>
      <div className="page">
        <h1 style={{ fontSize: 30 }}>Incoming hauls 🚛</h1>
        <p className="muted" style={{ marginTop: 10, lineHeight: 1.65 }}>
          Every request across all customers, with the drive from the San Leandro yard already
          measured.
        </p>

        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', margin: '22px 0 6px' }}>
          {FILTERS.map((option) => (
            <button
              key={option.key}
              className="slot"
              style={{ padding: '9px 16px', width: 'auto' }}
              aria-pressed={filter === option.key}
              onClick={() => setFilter(option.key)}
            >
              <span aria-hidden="true">{option.emoji}</span> {option.label}
              {counts[option.key] ? ` (${counts[option.key]})` : ''}
            </button>
          ))}
        </div>

        <Alert>{error}</Alert>

        {visible === null && <p className="muted">Loading…</p>}

        {visible?.length === 0 && (
          <div className="empty card" style={{ marginTop: 18 }}>
            <span className="empty-emoji" aria-hidden="true">🌿</span>
            <h3 style={{ marginBottom: 8 }}>Nothing here right now</h3>
            <p>The queue is clear for this filter.</p>
          </div>
        )}

        {visible?.map((request) => (
          <Link className="card card-link" to={`/staff/requests/${request.id}`} key={request.id}>
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
                {request.photo?.url && <img className="thumb" src={request.photo.url} alt="" />}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>
                    #{request.id} · {request.price_usd != null ? `$${request.price_usd}` : 'not priced'} ·{' '}
                    {request.customer?.username}
                  </div>
                  {request.pickup_date ? (
                    <div className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>
                      📅 {formatDate(request.pickup_date)} · {formatSlot(request.time_slot)}
                      <br />
                      📍 {request.pickup_address}
                      <br />
                      🚛 {request.driving_distance_miles} mi · {request.driving_duration_minutes} min
                      from the yard
                    </div>
                  ) : (
                    <div className="muted" style={{ fontSize: 14 }}>
                      No pickup window booked yet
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
