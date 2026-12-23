import { type PointerEvent, useRef, useState } from 'react'
import { isWearing, LOOK_ITEMS, type LookItem, putOn, takeOff } from '../booth/face/looks'
import type { Camera } from '../hooks/useCamera'

const DRAG_FROM = 8 // px before a press counts as a drag

/** What each one does when you move; eyes come first, as theirs is the most fun. */
const TRICKS: Record<LookItem, string> = {
  big: 'raise your eyebrows · ',
  googly: 'shake your head or wink · ',
  glasses: 'raise your eyebrows · ',
  hearts: 'try a smile · ',
  crown: '',
  cat: 'talk, wink or say meow · ',
}

/** Each item hangs from the rod by a short thread (the first path). */
function ItemDrawing({ item }: { item: LookItem }) {
  const drawings = {
    big: (
      <>
        <path d="M13 4 L13 17 M31 4 L31 17" />
        <circle className="dress-fill" cx="13" cy="28" r="9" />
        <circle className="dress-fill" cx="31" cy="28" r="9" />
        <path d="M14 26 L14 31 M32 26 L32 31 M5 19 L2 16 M39 19 L42 16" />
      </>
    ),
    googly: (
      <>
        <path d="M13 4 L13 17 M31 4 L31 17" />
        <circle className="dress-fill" cx="13" cy="28" r="9.5" />
        <circle className="dress-fill" cx="31" cy="28" r="9.5" />
        <circle className="dress-ink" cx="10.5" cy="30.5" r="4.6" />
        <circle className="dress-ink" cx="33" cy="25.5" r="4.6" />
      </>
    ),
    glasses: (
      <>
        <path d="M22 4 L22 23" />
        <path className="dress-fill" d="M4 20 L19 21 L18 30 Q16 36 10 35 Q5 34 4 20 Z M40 20 L25 21 L26 30 Q28 36 34 35 Q39 34 40 20 Z" />
        <path d="M19 24 Q22 21 25 24 M4 21 L1 18 M40 21 L43 18" />
      </>
    ),
    hearts: (
      <>
        <path d="M22 4 L22 17" />
        <path className="dress-fill" d="M22 38 C9 29 6 23 8 17 C11 10 19 11 22 18 C25 11 33 10 36 17 C38 23 35 29 22 38 Z" />
      </>
    ),
    cat: (
      <>
        <path d="M22 4 L22 20" />
        <path className="dress-fill" d="M7 33 Q5 22 8 13 L17 20 Q22 18.5 27 20 L36 13 Q39 22 37 33 Q22 43 7 33 Z" />
        <path d="M16 30 Q19 34 22 30 Q25 34 28 30 M10 29 L2 27 M10 32 L3 34 M34 29 L42 27 M34 32 L41 34" />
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
  else if (dressStatus === 'on') note = `${TRICKS[look.eyes ?? look.accessory ?? 'crown']}tap again to take off`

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
