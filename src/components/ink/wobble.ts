// Hand-inked geometry for the DOM-side drawings (frames, badges, buttons).
// Seeded, so a given element wobbles the same way on every render.

import { seeded } from '../../booth/sketch'

const f = (n: number) => n.toFixed(1)

/** One side of a box: a gentle curve with ends that overshoot or fall short. */
function side(rand: () => number, x1: number, y1: number, x2: number, y2: number, amp: number) {
  const j = (a: number) => (rand() - 0.5) * 2 * a
  const mx = (x1 + x2) / 2 + j(amp)
  const my = (y1 + y2) / 2 + j(amp)
  return `M${f(x1 + j(amp * 0.8))} ${f(y1 + j(amp * 0.8))} Q${f(mx)} ${f(my)} ${f(x2 + j(amp * 0.8))} ${f(y2 + j(amp * 0.8))}`
}

/**
 * A wobbly rectangle as four separate strokes, so corners overshoot or don't
 * quite meet, like a box drawn by hand.
 */
export function wobblyRect(w: number, h: number, seed: number, inset = 0, amp = 1.6, ox = 0, oy = 0): string {
  const rand = seeded(seed)
  const o = 3 // overshoot past corners
  const x0 = ox + inset
  const y0 = oy + inset
  const x1 = ox + w - inset
  const y1 = oy + h - inset
  return [
    side(rand, x0 - o * rand(), y0, x1 + o * rand(), y0, amp),
    side(rand, x1, y0 - o * rand(), x1, y1 + o * rand(), amp),
    side(rand, x1 + o * rand(), y1, x0 - o * rand(), y1, amp),
    side(rand, x0, y1 + o * rand(), x0, y0 - o * rand(), amp),
  ].join(' ')
}

/** An imperfect circle: a closed loop whose radius drifts, ending slightly past its start. */
export function wobblyCircle(cx: number, cy: number, r: number, seed: number, amp = 0.05): string {
  const rand = seeded(seed)
  const steps = 18
  const start = rand() * Math.PI * 2
  const pts: string[] = []
  const phase = rand() * 6
  for (let i = 0; i <= steps + 1; i++) {
    const a = start + (i / steps) * Math.PI * 2
    const rr = r * (1 + Math.sin(a * 2 + phase) * amp + (rand() - 0.5) * amp * 0.6)
    pts.push(`${i === 0 ? 'M' : 'L'}${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)}`)
  }
  return pts.join(' ')
}

/** Small stable hash for turning a string key into a seed. */
export function seedOf(key: string): number {
  let h = 2166136261
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}
