import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Shell } from '../components/ui'
import { createRequest, estimatePrice, uploadPhoto } from '../lib/api'

export default function NewRequest() {
  const navigate = useNavigate()
  const fileInput = useRef(null)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [stage, setStage] = useState('')

  function pickFile(event) {
    const chosen = event.target.files?.[0]
    if (!chosen) return
    setFile(chosen)
    setPreview(URL.createObjectURL(chosen))
    setError('')
  }

  async function onSubmit(event) {
    event.preventDefault()
    if (!file) {
      setError('Add one photo of the load so we can price it.')
      return
    }
    setError('')
    try {
      setStage('Uploading your photo…')
      const photoId = await uploadPhoto(file)

      setStage('Creating your request…')
      const requestId = await createRequest({ description: description.trim(), photoId })

      setStage('Our AI is looking at your photo…')
      await estimatePrice(requestId)

      navigate(`/requests/${requestId}`)
    } catch (err) {
      setError(err.message)
      setStage('')
    }
  }

  const busy = !!stage

  return (
    <Shell>
      <div className="page page-narrow">
        <h1 style={{ fontSize: 30 }}>What needs hauling? 🛋️</h1>
        <p className="muted" style={{ marginTop: 10, marginBottom: 24, lineHeight: 1.65 }}>
          One clear photo is all we need. Stand back far enough to get the whole pile in frame — the
          more we can see, the tighter the price.
        </p>

        <form className="card" onSubmit={onSubmit}>
          <Alert>{error}</Alert>

          <div className="field">
            <label>Photo of the load</label>
            <div
              className="dropzone"
              onClick={() => !busy && fileInput.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && fileInput.current?.click()}
            >
              {preview ? (
                <img className="dropzone-preview" src={preview} alt="The load you uploaded" />
              ) : (
                <>
                  <div className="dropzone-emoji" aria-hidden="true">📸</div>
                  <div style={{ fontWeight: 600, marginTop: 8 }}>Tap to add a photo</div>
                  <div className="hint">JPEG, PNG or WEBP</div>
                </>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={pickFile}
              style={{ display: 'none' }}
            />
            {preview && (
              <p className="hint">
                Not the right shot?{' '}
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '2px 6px', fontSize: 13, color: 'var(--leaf-deep)' }}
                  onClick={() => fileInput.current?.click()}
                >
                  Choose another
                </button>
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="description">Anything we should know? (optional)</label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="It's all on the driveway, nothing needs carrying down stairs. The mattress is king-size."
            />
            <p className="hint">
              Stairs, tight access, or something heavy hiding in the back — tell us and we&apos;ll
              factor it in.
            </p>
          </div>

          <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 24 }} disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" /> {stage}
              </>
            ) : (
              'Get my price →'
            )}
          </button>

          {busy && (
            <p className="hint" style={{ textAlign: 'center', marginTop: 14 }}>
              This usually takes about 15 seconds. Hang tight — don&apos;t close the tab. 🌿
            </p>
          )}
        </form>
      </div>
    </Shell>
  )
}
