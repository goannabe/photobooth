// Where the cat's head goes and how it feels: pose, outline and reactions as
// plain numbers. No drawing and no camera, so it can be unit-tested.
// Lengths are in face widths, from the middle of the head, y down the face.

import type { Point } from './tracker'

export const HEAD = {
  HALF_WIDTH: 0.76, // skull, with room for hair; the cheek ruffs add a little more
  OVER_BROW: 0.54, // above the top landmark, which stops at the hairline
  UNDER_CHIN: 0.1,
  MIN_UP: 1.02,
  MIN_DOWN: 0.8,
  TURN_WIDER: 0.08, // extra half-width in profile, for the back of the head
  YAW_FULL: 0.42, // nose this far off centre (in face widths) counts as fully turned
  PITCH_REST: 0.747, // forehead-to-nose over forehead-to-lip, looking straight ahead
  PITCH_FULL: 0.12,
} as const

/** The few landmarks the pose needs, in canvas pixels. */
export interface PosePoints {
  top: Point // hairline
  chin: Point
  sideL: Point
  sideR: Point
  nose: Point // tip
  lip: Point // top of the upper lip
}

export interface HeadPose {
  at: Point // canvas pixels
  unit: number // one face width, in canvas pixels
  tilt: number
  yaw: number // -1 to 1, towards the right of the unmirrored picture
  pitch: number // -1 (up) to 1 (down)
  half: number
  up: number
  down: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** A canvas point seen from `at`, in units of `unit`, with the head upright. */
export function toHead(p: Point, at: Point, unit: number, tilt: number): Point {
  const x = (p.x - at.x) / unit
  const y = (p.y - at.y) / unit
  return { x: x * Math.cos(tilt) + y * Math.sin(tilt), y: y * Math.cos(tilt) - x * Math.sin(tilt) }
}

export function poseHead(p: PosePoints, tilt: number): HeadPose {
  // Turning sideways narrows the face, so the forehead-to-lip height keeps the
  // size honest. (Not the chin: the whole head would swell with every word.)
  const unit = Math.max(1, dist(p.sideL, p.sideR), dist(p.top, p.lip) * 1.2)
  const at = { x: (p.sideL.x + p.sideR.x) / 2, y: (p.sideL.y + p.sideR.y) / 2 }
  const from = (q: Point) => toHead(q, at, unit, tilt)
  const yaw = clamp(from(p.nose).x / HEAD.YAW_FULL, -1, 1)
  const nod = dist(p.top, p.nose) / Math.max(1, dist(p.top, p.lip))
  return {
    at,
    unit,
    tilt,
    yaw,
    pitch: clamp((nod - HEAD.PITCH_REST) / HEAD.PITCH_FULL, -1, 1),
    half: HEAD.HALF_WIDTH + HEAD.TURN_WIDER * Math.abs(yaw),
    up: Math.max(HEAD.MIN_UP, HEAD.OVER_BROW - from(p.top).y),
    down: Math.max(HEAD.MIN_DOWN, from(p.chin).y + HEAD.UNDER_CHIN),
  }
}

// The right half from crown to chin, as quadratic curves: control, then end.
// x is a share of the half-width; y of `up` above the middle and `down` below.
// The pointed ends are tufts of fur.
const EDGE = [
  [0.36, -1.01, 0.6, -0.88], [0.9, -0.7, 0.98, -0.3], [1.03, -0.08, 1.01, 0.08],
  [1.05, 0.16, 1.12, 0.31], [1.06, 0.3, 1.01, 0.33],
  [1.04, 0.45, 1.08, 0.6], [0.99, 0.57, 0.93, 0.59],
  [0.94, 0.72, 0.92, 0.86], [0.85, 0.8, 0.77, 0.81],
  [0.68, 0.93, 0.5, 0.98], [0.34, 1.02, 0.2, 1.01], [0.1, 1.03, 0, 1.1],
] as const

/** The head's outline, clockwise from the crown, as closely spaced points. */
export function headOutline({ half, up, down }: Pick<HeadPose, 'half' | 'up' | 'down'>): Point[] {
  const put = (x: number, y: number): Point => ({ x: x * half, y: y * (y < 0 ? up : down) })
  const right: Point[] = [put(0, -1)]
  let from: readonly [number, number] = [0, -1]
  for (const [cx, cy, x, y] of EDGE) {
    for (let i = 1; i <= 8; i++) {
      const t = i / 8
      const a = (1 - t) ** 2
      const b = 2 * t * (1 - t)
      right.push(put(a * from[0] + b * cx + t * t * x, a * from[1] + b * cy + t * t * y))
    }
    from = [x, y]
  }
  const left = right.slice(1, -1).reverse().map((p) => ({ x: -p.x, y: p.y }))
  return [...right, ...left]
}

/** On above `on`, and stays on until it drops below `off`. */
export const latch = (was: boolean, v: number, on: number, off: number) => v > (was ? off : on)

/** Ignores wavering smaller than `slack`; bigger changes come through smoothly. */
export const steady = (was: number, v: number, slack = 0.02) => (v > was + slack ? v - slack : v < was - slack ? v + slack : was)

export const MEOW = {
  OPEN: 0.5, // jawOpen that earns a "meow!"
  CLOSE: 0.3, // and how far it must close before the next
  POP: 0.22, // seconds
  STAY: 1,
  FADE: 0.35,
  COOLDOWN: 3, // from one meow to the next
} as const

/** Size and strength of the bubble `age` seconds after it appears; null when it's over. */
export function meowAt(age: number, calm: boolean) {
  if (age < 0 || age > MEOW.POP + MEOW.STAY + MEOW.FADE) return null
  const alpha = Math.min(1, (MEOW.POP + MEOW.STAY + MEOW.FADE - age) / MEOW.FADE)
  if (calm || age >= MEOW.POP * 2) return { alpha, x: 1, y: 1 }
  // Squash in: wide and flat first, then a bounce up to its proper shape.
  const t = age / MEOW.POP
  const grow = Math.min(1, t * 1.6)
  const bounce = Math.cos(t * Math.PI * 1.5) * Math.exp(-t * 2.2)
  return { alpha, x: grow * (1 + 0.3 * bounce), y: grow * (1 - 0.45 * bounce) }
}

/**
 * A free spot for the bubble beside the head, inside the part of the picture
 * that gets printed (`left` to `right`). Null when the head fills the frame.
 */
export function meowSpot(pose: HeadPose, left: number, right: number, top: number, width: number, prefer: -1 | 1) {
  // The furthest the tilted head reaches from its middle, ruffs and ears included.
  const lean = Math.abs(Math.sin(pose.tilt))
  const reach = (pose.half * 1.13 + lean * (pose.up + 0.3 - pose.half)) * pose.unit
  const spots = ([prefer, -prefer] as (-1 | 1)[]).map((side) => {
    const room = side > 0 ? right - (pose.at.x + reach) : pose.at.x - reach - left
    const size = Math.min(1, room / (width * pose.unit * 1.12))
    return { side, size, x: pose.at.x + side * (reach + (width * pose.unit * 1.06 * size) / 2) }
  })
  const best = spots[0].size >= Math.min(1, spots[1].size) ? spots[0] : spots[1]
  if (best.size < 0.35) return null
  return { ...best, y: Math.max(top + width * 0.4 * pose.unit * best.size, pose.at.y - 0.3 * pose.unit) }
}
