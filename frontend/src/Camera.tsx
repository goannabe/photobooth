import { useEffect, useRef, useState } from 'react'

const SHOTS_PER_STRIP = 4

interface CameraProps {
  onStripComplete: (photos: Blob[], strip: Blob) => void
}

function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(video, 0, 0)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('capture failed'))), 'image/jpeg', 0.92)
  })
}

async function compositeStrip(shots: Blob[]): Promise<Blob> {
  const images = await Promise.all(
    shots.map(
      (blob) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve(img)
          img.onerror = reject
          img.src = URL.createObjectURL(blob)
        }),
    ),
  )

  const padding = 20
  const gap = 16
  const frameWidth = Math.max(...images.map((img) => img.width))
  const frameHeight = Math.max(...images.map((img) => img.height))
  const canvas = document.createElement('canvas')
  canvas.width = frameWidth + padding * 2
  canvas.height = frameHeight * images.length + gap * (images.length - 1) + padding * 2

  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#111'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  images.forEach((img, i) => {
    const y = padding + i * (frameHeight + gap)
    ctx.drawImage(img, padding, y, frameWidth, frameHeight)
  })

  images.forEach((img) => URL.revokeObjectURL(img.src))

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('composite failed'))), 'image/jpeg', 0.95)
  })
}

export function Camera({ onStripComplete }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [shots, setShots] = useState<Blob[]>([])
  const [shotPreviews, setShotPreviews] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let stream: MediaStream | null = null

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        stream = s
        if (videoRef.current) videoRef.current.srcObject = s
      })
      .catch((err) => setError(err.message ?? 'Could not access camera'))

    return () => {
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function handleCapture() {
    if (!videoRef.current || busy || shots.length >= SHOTS_PER_STRIP) return
    setBusy(true)
    try {
      const blob = await captureFrame(videoRef.current)
      const next = [...shots, blob]
      setShots(next)
      setShotPreviews((prev) => [...prev, URL.createObjectURL(blob)])

      if (next.length === SHOTS_PER_STRIP) {
        const strip = await compositeStrip(next)
        onStripComplete(next, strip)
        setShots([])
        setShotPreviews((prev) => {
          prev.forEach((url) => URL.revokeObjectURL(url))
          return []
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Capture failed')
    } finally {
      setBusy(false)
    }
  }

  if (error) {
    return <p className="camera-error">Camera error: {error}</p>
  }

  return (
    <div className="camera">
      <video ref={videoRef} autoPlay playsInline muted className="camera-preview" />
      <div className="camera-controls">
        <button onClick={handleCapture} disabled={busy || shots.length >= SHOTS_PER_STRIP}>
          Take photo ({shots.length}/{SHOTS_PER_STRIP})
        </button>
      </div>
      <div className="camera-thumbnails">
        {shotPreviews.map((src, i) => (
          <img key={i} src={src} alt={`shot ${i + 1}`} />
        ))}
      </div>
    </div>
  )
}
