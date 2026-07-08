import { useEffect, useState } from 'react'
import { Camera } from './Camera'
import { PhotoStrip } from './PhotoStrip'
import { AuthForm } from './AuthForm'
import { api, type PhotoStripSummary } from './api'
import './App.css'

function App() {
  const [authed, setAuthed] = useState(() => !!localStorage.getItem('token'))
  const [strips, setStrips] = useState<PhotoStripSummary[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (authed) refreshStrips()
  }, [authed])

  async function refreshStrips() {
    try {
      setStrips(await api.listStrips())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load photos')
    }
  }

  async function handleStripComplete(photos: Blob[], strip: Blob) {
    try {
      await api.uploadStrip(photos, strip)
      await refreshStrips()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  async function handleReorder(stripId: string, orderedPhotoIds: string[]) {
    try {
      await api.reorder(stripId, orderedPhotoIds)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed')
    }
  }

  function handleLogout() {
    localStorage.removeItem('token')
    setAuthed(false)
    setStrips([])
  }

  if (!authed) {
    return (
      <main className="app-shell">
        <h1>Photobooth</h1>
        <AuthForm onAuthenticated={() => setAuthed(true)} />
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>Photobooth</h1>
        <button className="link-button" onClick={handleLogout}>
          Log out
        </button>
      </header>

      {error && <p className="auth-error">{error}</p>}

      <Camera onStripComplete={handleStripComplete} />

      <section className="strips">
        <h2>Your strips</h2>
        {strips.length === 0 && <p>No strips yet — take 4 photos to make one.</p>}
        {strips.map((strip) => (
          <PhotoStrip key={strip.id} strip={strip} onReorder={handleReorder} />
        ))}
      </section>
    </main>
  )
}

export default App
