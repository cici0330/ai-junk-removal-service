import { Link } from 'react-router-dom'
import { Shell } from '../components/ui'
import { getToken } from '../lib/api'

const STEPS = [
  {
    emoji: '📸',
    tint: 'var(--peach)',
    title: 'Show us the pile',
    body: 'Snap one photo of the couch, the garage corner, the curbside heap — whatever needs to go. Add a sentence if you like.',
  },
  {
    emoji: '🤖',
    tint: 'var(--butter)',
    title: 'Get a price, not a callback',
    body: 'Our AI reads the photo, lists what it sees, and puts a real number on it. No walkthrough, no waiting for a quote email.',
  },
  {
    emoji: '📅',
    tint: 'var(--sky)',
    title: 'Pick your hour',
    body: 'Choose a weekday and a one-hour window. We check the drive from our San Leandro yard before we confirm.',
  },
  {
    emoji: '♻️',
    tint: 'var(--lilac)',
    title: 'We haul, you forget',
    body: 'Our crew loads it, sweeps up, and takes it to be donated or recycled wherever we can.',
  },
]

export default function Home() {
  const signedIn = !!getToken()

  return (
    <Shell>
      <section className="hero">
        <span className="float" style={{ left: '7%', top: '18%' }} aria-hidden="true">🛋️</span>
        <span className="float" style={{ right: '9%', top: '12%', animationDelay: '1.2s' }} aria-hidden="true">📦</span>
        <span className="float" style={{ left: '13%', bottom: '10%', animationDelay: '2.4s' }} aria-hidden="true">🪑</span>
        <span className="float" style={{ right: '12%', bottom: '14%', animationDelay: '0.6s' }} aria-hidden="true">♻️</span>

        <span className="hero-badge">🌿 Serving the East Bay & Peninsula</span>
        <h1>
          That pile in the driveway?
          <br />
          Photograph it. We&apos;ll price it.
        </h1>
        <p className="lede">
          BayHaul hauls away furniture, appliances, garage clutter and construction debris across
          the Bay Area. Send one photo and get an honest number back in about a minute — no site
          visit, no phone tag.
        </p>
        <div className="hero-cta">
          <Link className="btn btn-primary btn-lg" to={signedIn ? '/new' : '/login'}>
            Get my price →
          </Link>
          <Link className="btn btn-soft btn-lg" to={signedIn ? '/requests' : '/login'}>
            {signedIn ? 'My requests' : 'I already have a request'}
          </Link>
        </div>
        <div className="haul-line" aria-hidden="true">
          🛏️ 🚪 🧺 🚛 🪴 🧹 📺
        </div>
      </section>

      <div className="page">
        <h2 style={{ textAlign: 'center', fontSize: 28 }}>How a BayHaul pickup works</h2>
        <p className="muted" style={{ textAlign: 'center', maxWidth: 500, margin: '12px auto 26px', lineHeight: 1.65 }}>
          Four steps, and only one of them needs anything from you.
        </p>

        <div className="steps">
          {STEPS.map((step, i) => (
            <div className="step" key={step.title}>
              <div className="step-emoji" style={{ background: step.tint }} aria-hidden="true">
                {step.emoji}
              </div>
              <h3>
                {i + 1}. {step.title}
              </h3>
              <p>{step.body}</p>
            </div>
          ))}
        </div>

        <div className="strip">
          <h2>Straight pricing, from a photo 🧾</h2>
          <p>
            A single-item pickup starts around $95. A half-truck load runs about $350. You see the
            number and the item list before you commit to anything — and you can walk away.
          </p>
          <Link className="btn btn-primary btn-lg" to={signedIn ? '/new' : '/login'}>
            Start a request
          </Link>
        </div>

        <p className="muted" style={{ textAlign: 'center', marginTop: 34, fontSize: 13.5 }}>
          On the BayHaul crew?{' '}
          <Link to="/staff/login" style={{ color: 'var(--leaf-deep)', fontWeight: 600 }}>
            Open dispatch
          </Link>
        </p>
      </div>
    </Shell>
  )
}
