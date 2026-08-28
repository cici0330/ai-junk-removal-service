import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Shell, StatusPill, formatDate, formatSlot } from '../components/ui'
import { TIME_SLOTS, bookPickup, geocodeAddress, getRequest } from '../lib/api'

function nextWeekday() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1)
  return date.toISOString().slice(0, 10)
}

function isWeekend(value) {
  if (!value) return false
  const [y, m, d] = value.split('-').map(Number)
  const day = new Date(y, m - 1, d).getDay()
  return day === 0 || day === 6
}

export default function RequestDetail() {
  const { id } = useParams()
  const [request, setRequest] = useState(null)
  const [error, setError] = useState('')

  const [date, setDate] = useState(nextWeekday)
  const [slot, setSlot] = useState('')
  const [address, setAddress] = useState('')
  const [stage, setStage] = useState('')
  const [formError, setFormError] = useState('')

  async function refresh() {
    try {
      setRequest(await getRequest(id))
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 6000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const canBook = request && (request.status === 'quoted' || request.status === 'declined')
  const rebooking = request?.status === 'declined'

  async function onBook(event) {
    event.preventDefault()
    setFormError('')

    if (!slot) return setFormError('Pick a one-hour window.')
    if (isWeekend(date)) return setFormError('We only run pickups Monday through Friday.')
    if (!address.trim()) return setFormError('Where should the crew go?')

    try {
      // The Book Pickup action takes coordinates, not an address string, so the
      // address has to be geocoded here in the browser before we call it.
      setStage('Finding that address…')
      const { latitude, longitude } = await geocodeAddress(address.trim())

      setStage('Measuring the drive from our yard…')
      await bookPickup({
        requestId: Number(id),
        date,
        slot,
        address: address.trim(),
        latitude,
        longitude,
      })

      setStage('')
      setSlot('')
      setAddress('')
      await refresh()
    } catch (err) {
      setFormError(err.message)
      setStage('')
    }
  }

  if (error) {
    return (
      <Shell>
        <div className="page page-narrow">
          <Alert>{error}</Alert>
          <Link className="btn btn-soft" to="/requests">
            ← Back to my requests
          </Link>
        </div>
      </Shell>
    )
  }

  if (!request) {
    return (
      <Shell>
        <div className="page page-narrow">
          <p className="muted">Loading…</p>
        </div>
      </Shell>
    )
  }

  return (
    <Shell>
      <div className="page page-narrow">
        <Link className="muted" to="/requests" style={{ fontSize: 14 }}>
          ← My requests
        </Link>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="muted" style={{ fontSize: 13 }}>
                Estimated total
              </div>
              <div className="price">
                {request.price_usd != null ? `$${request.price_usd}` : '—'}
              </div>
            </div>
            <StatusPill status={request.status} />
          </div>

          {request.photo?.url && (
            <img
              src={request.photo.url}
              alt="The load you submitted"
              style={{ width: '100%', borderRadius: 16, marginTop: 20, display: 'block' }}
            />
          )}

          {request.description && (
            <p style={{ marginTop: 18, lineHeight: 1.65 }}>{request.description}</p>
          )}

          {request.detected_items && (
            <>
              <div className="section-title" style={{ marginTop: 22, marginBottom: 8 }}>
                What our AI spotted 🔍
              </div>
              <div className="items-list">{request.detected_items}</div>
            </>
          )}

          {request.status !== 'quoted' && (
            <div className="stat-row">
              <div className="stat">
                <div className="stat-label">Pickup</div>
                <div className="stat-value">
                  {formatDate(request.pickup_date)}, {formatSlot(request.time_slot)}
                </div>
              </div>
              <div className="stat">
                <div className="stat-label">Drive from yard</div>
                <div className="stat-value">
                  {request.driving_distance_miles} mi · {request.driving_duration_minutes} min
                </div>
              </div>
            </div>
          )}

          {request.pickup_address && request.status !== 'quoted' && (
            <p className="muted" style={{ marginTop: 14, fontSize: 14 }}>
              📍 {request.pickup_address}
            </p>
          )}

          {request.staff_note && (
            <div className="note">
              <strong>Note from the BayHaul crew:</strong>
              <br />
              {request.staff_note}
            </div>
          )}
        </div>

        {request.status === 'scheduled' && (
          <div className="card">
            <h3 style={{ fontSize: 19, marginBottom: 8 }}>Waiting on the crew ⏳</h3>
            <p className="muted" style={{ lineHeight: 1.65, margin: 0 }}>
              Dispatch is checking the route and the schedule. You&apos;ll see this update as soon as
              they confirm — usually within the hour on a weekday.
            </p>
          </div>
        )}

        {request.status === 'accepted' && (
          <div className="card" style={{ background: 'var(--leaf-mist)', borderColor: 'transparent' }}>
            <h3 style={{ fontSize: 19, marginBottom: 8 }}>You&apos;re on the schedule 🎉</h3>
            <p style={{ lineHeight: 1.65, margin: 0 }}>
              See you {formatDate(request.pickup_date)} between {formatSlot(request.time_slot)}.
              Leave the load somewhere the crew can reach — no need to be home if it&apos;s outside.
            </p>
          </div>
        )}

        {canBook && (
          <form className="card" onSubmit={onBook}>
            <h3 style={{ fontSize: 19, marginBottom: 6 }}>
              {rebooking ? 'Try another window 📅' : 'Book your pickup 📅'}
            </h3>
            <p className="muted" style={{ marginBottom: 20, lineHeight: 1.6, fontSize: 14.5 }}>
              {rebooking
                ? 'That slot did not work out. Pick a new day, window or address and send it back to dispatch.'
                : 'We run Monday to Friday, 10am to 7pm Pacific, in one-hour windows.'}
            </p>

            <Alert>{formError}</Alert>

            <div className="field">
              <label htmlFor="date">Pickup day</label>
              <input
                id="date"
                type="date"
                value={date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
              />
              {isWeekend(date) && <p className="hint">That&apos;s a weekend — we&apos;re closed.</p>}
            </div>

            <div className="field">
              <label>Time window</label>
              <div className="slot-grid">
                {TIME_SLOTS.map((option) => (
                  <button
                    type="button"
                    key={option}
                    className="slot"
                    aria-pressed={slot === option}
                    onClick={() => setSlot(option)}
                  >
                    {formatSlot(option)}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="address">Pickup address</label>
              <input
                id="address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="672 11th St, Oakland, CA 94607"
              />
              <p className="hint">
                Include the city and ZIP so we can measure the drive from our San Leandro yard.
              </p>
            </div>

            <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 22 }} disabled={!!stage}>
              {stage ? (
                <>
                  <span className="spinner" /> {stage}
                </>
              ) : rebooking ? (
                'Resubmit request'
              ) : (
                'Confirm this window'
              )}
            </button>
          </form>
        )}
      </div>
    </Shell>
  )
}
