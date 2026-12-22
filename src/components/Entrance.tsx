import { useState } from 'react'
import { APP_NAME } from '../appName'
import { Hint } from './ink/parts'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/*
 * The opening booth is fixed, hand-authored line art: every shape is ONE
 * continuous stroke, its wobble baked into the curve geometry, closed shapes
 * closed with Z so corners join cleanly. No generator, no double-ruling, no
 * displacement filter, one stroke weight (booth.css). Static and stateless:
 * the only movement is the curtain. Edit coordinates by hand.
 */

/** Vintage signage capitals, drawn as single strokes rather than set in a font. */
function SignLettering({ x, y }: { x: number; y: number }) {
  // Each glyph sits in a 22×34 box; slight per-letter tilt keeps it hand-made.
  const glyphs = [
    'M2 34 L 2.5 1 Q 21 0, 20.5 9.5 Q 20 18, 2.5 17.5', // P
    'M2 1 L 2 34 M20 1 L 20.5 34 M2 17 L 20 17.5', // H
    'M11 1 C 23 1, 23.5 34, 11 34 C -1 34, -0.5 1, 11 1 Z', // O
    'M0 1.5 L 22 1 M11 1 L 11.5 34', // T
    'M11 1 C 23 1, 23.5 34, 11 34 C -1 34, -0.5 1, 11 1 Z', // O
    'M19.5 5 C 16 -1, 2 0, 2.5 9 C 3 18, 20 15, 20 25 C 20 35, 4 36, 1 29', // S
  ]
  const tilts = [-2, 1.5, -1, 2, -1.5, 1]
  return (
    <g transform={`translate(${x} ${y})`}>
      {glyphs.map((d, i) => (
        <path key={i} d={d} transform={`translate(${i * 30} 0) rotate(${tilts[i]} 11 17)`} />
      ))}
    </g>
  )
}

/**
 * One half of the short curtain. The paper backing (hides the room) is fill
 * only and follows the ink edge exactly, so it never shows as a second line.
 * The seam at x = 124 is straight, so the mirrored halves draw it in the same place.
 */
function CurtainHalf({ side }: { side: 'l' | 'r' }) {
  // drawn for the left half; the right half is the same shape mirrored around x = 124
  const flip = side === 'r' ? 'matrix(-1 0 0 1 248 0)' : undefined
  return (
    <g className={`curtain-${side}`}>
      <g transform={flip}>
        <path className="paper" d="M36 128 L 124 126.5 L 124 302 Q 102 312, 80 302 Q 58 292, 37 304 C 30 240, 42 180, 36 128 Z" />
        <path d="M36 128 C 42 180, 30 240, 37 304 Q 58 292, 80 302 Q 102 312, 124 302 L 124 126.5" />
        <path d="M66 136 C 72 190, 60 240, 67.5 297.9" />
        <path d="M96 134 C 90 180, 102 236, 95 306.5" />
      </g>
    </g>
  )
}

/**
 * Original booth exterior, seen from the front. Left: the booth room behind
 * a short curtain, the stool showing beneath it. Right: the machine: camera
 * window, coin slot, start button and the print slot with a strip hanging
 * out. Strokes don't scale (booth.css), so the pen stays the same weight
 * however big the booth is drawn.
 */
export function BoothDrawing({ opening }: { opening: boolean }) {
  return (
    <svg viewBox="0 4 400 466" className={`booth${opening ? ' opening' : ''}`} aria-hidden="true">
      <g className="ink">
        {/* sign on two posts */}
        <path d="M100.5 10.5 C 160 8.5, 236 11.5, 299.5 9.5 C 301 28, 299 50, 300.5 70 C 236 71.5, 164 68.5, 100 70.5 C 98.5 50, 101.5 30, 100.5 10.5 Z" />
        <SignLettering x={114} y={23} />
        <path d="M150 70 Q 151 79, 150.5 88.3" />
        <path d="M250 70.2 Q 249.5 79, 250.5 88.3" />

        {/* cabinet, top rail, divider between room and machine */}
        <path d="M16.5 88.5 C 130 86.5, 270 90, 383.5 88 C 385.5 200, 382.5 340, 384 450 C 270 451.5, 130 448.5, 16 450.5 C 14.5 340, 18 200, 16.5 88.5 Z" />
        <path d="M16.6 112 Q 200 110, 383.9 112.5" />
        <path d="M232 111.3 Q 234 280, 232 449.8" />

        {/* the room: stool first, so the curtain hangs in front of it */}
        <path d="M88 346 Q 124 334, 160 346 Q 124 358, 88 346 Z" />
        <path d="M88 346 L 89 354 Q 124 368, 159 354 L 160 346" />
        <path d="M120 361.4 Q 119 392, 119 424.5" />
        <path d="M129 361.6 Q 130 392, 130 424.5" />
        <path d="M100 430 Q 124 418, 148 430 Q 124 440, 100 430 Z" />

        {/* short curtain on its rod, rod running wall to divider */}
        <CurtainHalf side="l" />
        <CurtainHalf side="r" />
        <path d="M17.2 128 Q 124 124, 231.4 127.5" />

        {/* machine: camera window with lens and glare */}
        <path d="M254.5 130.5 C 290 129, 328 131.5, 361.5 130 C 363 160, 361 190, 362 216 C 328 217.5, 290 215, 254 216.5 C 252.8 190, 255.2 160, 254.5 130.5 Z" />
        <path d="M308 152 C 319.8 151.7, 329.3 161.4, 329 173.2 C 328.7 184.9, 319.4 194.3, 307.7 194 C 296.1 193.7, 286.8 184.5, 287 172.8 C 287.2 161.1, 296.5 152.3, 308 152 Z" />
        <path d="M296 163 Q 298 159.5, 301 157" />
        <path d="M294 170 Q 294.6 167.8, 296 166" />

        {/* coin slot + start button */}
        <path d="M262.5 244.5 C 274 243.6, 286 244.8, 297.5 244 C 298.4 260, 297.6 276, 298 292 C 286 292.8, 274 291.6, 262 292.5 C 261.4 276, 262.8 260, 262.5 244.5 Z" />
        <path d="M280 254 Q 280.6 268, 280 282" />
        <path d="M334 253 C 342.4 252.8, 349.2 259.8, 349 268.2 C 348.8 276.5, 342 283.2, 333.7 283 C 325.5 282.8, 318.8 276, 319 267.8 C 319.2 259.5, 325.8 253.2, 334 253 Z" />

        {/* print slot with a fresh strip hanging out of it (no top edge: it is still in the slot) */}
        <path d="M258 330 Q 308 327, 358 330" />
        <g transform="rotate(2 308 380)">
          <path d="M292.4 329 C 291.6 364, 292.8 398, 292 432.4 C 303 431.6, 313 432.7, 324 432 C 323.4 398, 324.5 364, 323.6 328" />
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              transform={`translate(0 ${i * 23})`}
              d="M297.5 338.5 C 304.5 338, 311.5 338.8, 318.5 338.2 C 319 344, 318.6 350, 319 356 C 312 356.5, 304.5 355.8, 297 356.4 C 296.6 350, 297.4 344, 297.5 338.5 Z"
            />
          ))}
        </g>

        {/* feet + floor */}
        <path d="M36 450.6 Q 36.2 456.5, 36.5 462.6" />
        <path d="M364 450.2 Q 363.8 456, 363.6 462" />
        <path d="M2 462 Q 200 467, 398 461" />
      </g>
    </svg>
  )
}

export function Entrance({ onEnter }: { onEnter: () => void }) {
  const [opening, setOpening] = useState(false)

  function enter() {
    if (opening) return
    if (reducedMotion()) {
      onEnter()
      return
    }
    setOpening(true)
    window.setTimeout(onEnter, 820)
  }

  return (
    <main className="screen entrance">
      <header className="topline">
        <span className="label">{APP_NAME.toLowerCase()}</span>
      </header>
      <div className="entrance-stage">
        <button type="button" className="booth-button" onClick={enter} aria-label="enter the booth">
          <BoothDrawing opening={opening} />
        </button>
        <Hint arrow="up" className="entrance-hint">
          tap the curtain to step in
        </Hint>
      </div>
      <p className="label entrance-foot">two people · two places · one strip</p>
    </main>
  )
}
