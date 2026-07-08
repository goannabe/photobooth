import { useState } from 'react'
import type { PhotoStripSummary } from './api'

interface PhotoStripProps {
  strip: PhotoStripSummary
  onReorder: (stripId: string, orderedPhotoIds: string[]) => void
}

export function PhotoStrip({ strip, onReorder }: PhotoStripProps) {
  const [photos, setPhotos] = useState(strip.photos)
  const [dragIndex, setDragIndex] = useState<number | null>(null)

  function handleDrop(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) return
    const next = [...photos]
    const [moved] = next.splice(dragIndex, 1)
    next.splice(targetIndex, 0, moved)
    setPhotos(next)
    setDragIndex(null)
    onReorder(strip.id, next.map((p) => p.id))
  }

  return (
    <div className="photo-strip">
      <p className="strip-date">{new Date(strip.createdAt).toLocaleString()}</p>
      <div className="strip-photos">
        {photos.map((photo, i) => (
          <img
            key={photo.id}
            src={photo.url}
            alt={`photo ${i + 1}`}
            draggable
            onDragStart={() => setDragIndex(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(i)}
            className="strip-photo"
          />
        ))}
      </div>
    </div>
  )
}
