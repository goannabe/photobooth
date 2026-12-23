import { type PointerEvent, useRef, useState } from 'react'
import { isWearing, LOOK_ITEMS, type LookItem, putOn, takeOff } from '../booth/face/looks'
import type { Camera } from '../hooks/useCamera'

const DRAG_FROM = 8 // px before a press counts as a drag

/** Each item hangs from the rod by a short thread (the first path). */
function ItemDrawing({ item }: { item: LookItem }) {
  const drawings = {
    eyes: (
      <>
        <path d="M13 4 L13 17 M31 4 L31 17" />
        <circle className="dress-fill" cx="13" cy="28" r="9" />
        <circle className="dress-fill" cx="31" cy="28" r="9" />
        <path d="M14 26 L14 31 M32 26 L32 31 M5 19 L2 16 M39 19 L42 16" />
      </>
    ),
    cat: (
      <>
        <path d="M22 4 L22 20" />
        <path className="dress-fill" d="M6 34 L9 13 L18 22 Q22 20 26 22 L35 13 L38 34 Q22 27 6 34 Z" />
        <path d="M12 38 L3 40 M32 38 L41 40" />
      </>
    ),
    hearts: (
      <>
        <path d="M22 4 L22 17" />
        <path className="dress-fill" d="M22 38 C9 29 6 23 8 17 C11 10 19 11 22 18 C25 11 33 10 36 17 C38 23 35 29 22 38 Z" />
      </>
    ),
    crown: (
      <>
        <path d="M22 4 L22 14" />
        <path className="dress-fill" d="M8 36 L5 19 L15 26 L22 14 L29 26 L39 19 L36 36 Q22 40 8 36 Z" />
        <path d="M9 31 Q22 35 35 31" />
      </>
    ),
  }
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true">
      {drawings[item]}
    </svg>
  )
}

/** The dress-up rail: tap an item to wear it, or drag it onto your own window. */
export function DressUpRail({ camera }: { camera: Camera }) {
  const { look, dressStatus, status } = camera
  const press = useRef<{ x: number; y: number; dragged: boolean } | null>(null)
  const [ghost, setGhost] = useState<{ item: LookItem; x: number; y: number } | null>(null)

  const move = (item: LookItem) => (e: PointerEvent) => {
    const p = press.current
    if (!p || !e.buttons) return
    if (!p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_FROM) return
    p.dragged = true
    setGhost({ item, x: e.clientX, y: e.clientY })
  }
  const drop = (item: LookItem) => (e: PointerEvent) => {
    setGhost(null)
    if (!press.current?.dragged) return // a tap: onClick deals with it
    const over = document.elementFromPoint(e.clientX, e.clientY)
    if (over?.closest('[data-dress-target]')) camera.setLook(putOn(look, item))
  }

  let note = 'tap to wear, or drag onto your face'
  if (status === 'blocked' || status === 'unavailable') note = 'dress-up needs your camera'
  else if (dressStatus === 'loading') note = 'fetching the dress-up box…'
  else if (dressStatus === 'slow') note = 'too much for this device — back to plain'
  else if (dressStatus === 'broken') note = 'dress-up isn’t working here — back to plain'
  else if (dressStatus === 'on') note = look.eyes ? 'raise your eyebrows · tap again to take off' : look.accessory === 'crown' ? 'tap again to take off' : 'try a smile · tap again to take off'

  return (
    <div className="dress" role="group" aria-label="dress up">
      <div className="dress-rail">
        <svg className="dress-rod" viewBox="0 0 300 8" preserveAspectRatio="none" aria-hidden="true">
          <path d="M1 5 Q 80 2, 150 4.5 T 299 4" vectorEffect="non-scaling-stroke" />
        </svg>
        {LOOK_ITEMS.map(({ id, label }) => {
          const on = isWearing(look, id)
          return (
            <button
              key={id}
              type="button"
              className="dress-item"
              aria-pressed={on}
              disabled={status !== 'live'}
              onPointerDown={(e) => {
                press.current = { x: e.clientX, y: e.clientY, dragged: false }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={move(id)}
              onPointerUp={drop(id)}
              onPointerCancel={() => {
                press.current = null
                setGhost(null)
              }}
              onClick={() => {
                const dragged = press.current?.dragged
                press.current = null
                if (!dragged) camera.setLook(on ? takeOff(look, id) : putOn(look, id))
              }}
            >
              <ItemDrawing item={id} />
              {label}
            </button>
          )
        })}
      </div>
      <p className="hand soft dress-note" role="status">
        {note}
      </p>
      {ghost && (
        <div className="dress-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <ItemDrawing item={ghost.item} />
        </div>
      )}
    </div>
  )
}
