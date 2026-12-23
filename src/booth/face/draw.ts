// The inked accessories. Everything is drawn in "face units" (1 = the width of
// the face) around an anchor on the face, tilted with the head. Pure functions
// of the face and the time, so a still caught mid-animation looks finished.

import { doodleById, drawDoodle } from '../doodles'
import { type Lens, throughLens } from './eyeWarp'
import type { Accessory } from './looks'
import { AT, type FacePoints, type Point } from './tracker'

const INK = '#161616'

export interface Face {
  points: FacePoints // in canvas pixels
  smile: number
  jaw: number
  pucker: number
  scrunch: number
  brows: number
  blink: [number, number]
}

export interface FloatingHeart {
  born: number // seconds
  side: -1 | 1
  drift: number // -1 to 1
}

export interface Moment {
  t: number // seconds
  still: boolean // reduced motion: follow the face, but no extra movement
  hearts: FloatingHeart[]
}

export const HEART_LIFE = 1.8

type Ctx = CanvasRenderingContext2D
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function measure(points: FacePoints) {
  const eyeL = mid(points[AT.eyes[0].upper], points[AT.eyes[0].upper + AT.lidPoints - 1])
  const eyeR = mid(points[AT.eyes[1].upper], points[AT.eyes[1].upper + AT.lidPoints - 1])
  const tall = dist(points[AT.brow], points[AT.chin])
  return {
    eyeL,
    eyeR,
    // Turning sideways narrows the face but not its height; don't shrink with it.
    unit: Math.max(dist(points[AT.sideL], points[AT.sideR]), tall * 0.75),
    tilt: Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x),
  }
}

/** Draw inside face units: origin at `at`, x along the eyes, -y up through the head. */
function onFace(ctx: Ctx, at: Point, unit: number, tilt: number, draw: () => void) {
  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.rotate(tilt)
  ctx.scale(unit, unit)
  ctx.lineWidth = 0.022
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  draw()
  ctx.restore()
}

export const inked = (ctx: Ctx, d: string, fill?: string) => {
  const p = new Path2D(d)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(p)
  }
  ctx.stroke(p)
}

function blush(ctx: Ctx, face: Face, unit: number, tilt: number) {
  for (const cheek of [AT.cheekL, AT.cheekR]) {
    onFace(ctx, face.points[cheek], unit, tilt, () => {
      ctx.fillStyle = 'rgba(244, 114, 160, 0.5)'
      ctx.beginPath()
      ctx.ellipse(0, 0.03, 0.12, 0.075, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.lineWidth = 0.012
      for (const x of [-0.05, 0, 0.05]) inked(ctx, `M${x + 0.015} 0 L${x - 0.015} 0.06`)
    })
  }
}

/** Big square-ish frames, sized to go round the googly eyes too. Units here: 1 = eye to eye. */
function glasses(ctx: Ctx, face: Face, _unit: number, tilt: number, m: Moment) {
  const { eyeL, eyeR } = measure(face.points)
  const apart = Math.max(1, dist(eyeL, eyeR))
  const bridge = mid(eyeL, eyeR)
  onFace(ctx, bridge, apart, tilt, () => {
    // raised eyebrows lift them off the nose
    ctx.translate(0, 0.03 - (m.still ? 0 : face.brows * 0.14))
    ctx.lineWidth = 0.075
    for (const side of [-1, 1]) {
      // The arm runs back to the ear, and disappears when that side turns away.
      const ear = face.points[side < 0 ? AT.sideL : AT.sideR]
      const reach = ((ear.x - bridge.x) * Math.cos(tilt) + (ear.y - bridge.y) * Math.sin(tilt)) / apart
      if (reach * side > 0.98) inked(ctx, `M${side * 0.94} -0.24 L${reach} -0.17`)
      ctx.save()
      ctx.scale(side, 1)
      ctx.translate(0.5, 0)
      inked(ctx, 'M-0.42 -0.3 Q-0.42 -0.43 -0.28 -0.43 L0.32 -0.45 Q0.47 -0.45 0.46 -0.3 L0.43 0.12 Q0.38 0.44 0.02 0.44 Q-0.36 0.44 -0.4 0.1 Z')
      ctx.restore()
      // glare: two pen strokes, slanting the same way on both lenses
      ctx.save()
      ctx.translate(side * 0.5, 0)
      ctx.strokeStyle = 'rgba(255, 253, 246, 0.85)'
      ctx.lineWidth = 0.035
      inked(ctx, 'M0.2 -0.32 L0.08 -0.16 M0.31 -0.29 L0.24 -0.19')
      ctx.restore()
    }
    inked(ctx, 'M-0.09 -0.16 Q0 -0.25 0.09 -0.16')
  })
}

function hearts(ctx: Ctx, face: Face, unit: number, tilt: number, m: Moment) {
  blush(ctx, face, unit, tilt)
  const heart = doodleById('heart')!
  const put = (side: number, x: number, y: number, size: number, turn: number) =>
    onFace(ctx, face.points[side < 0 ? AT.sideL : AT.sideR], unit, tilt, () => drawDoodle(ctx, heart, x, y, size, turn))
  if (m.still) {
    if (face.smile > 0.35) for (const side of [-1, 1]) put(side, side * 0.14, -0.2, 0.17, side * 12)
    return
  }
  for (const h of m.hearts) {
    const age = (m.t - h.born) / HEART_LIFE
    if (age < 0 || age > 1) continue
    ctx.save()
    ctx.globalAlpha *= Math.min(1, (1 - age) * 3)
    const sway = Math.sin(age * 7 + h.drift * 3) * 0.05
    put(h.side, h.side * (0.1 + h.drift * 0.07) + sway, 0.1 - age * 0.85, 0.2 * Math.min(1, age * 6), h.drift * 25)
    ctx.restore()
  }
}

function crown(ctx: Ctx, face: Face, unit: number, tilt: number, m: Moment) {
  const sparkle = doodleById('sparkle')!
  onFace(ctx, face.points[AT.brow], unit, tilt, () => {
    ctx.translate(0, -0.08)
    inked(ctx, 'M-0.36 0.02 L-0.42 -0.32 L-0.2 -0.16 L0 -0.42 L0.2 -0.16 L0.42 -0.32 L0.36 0.02 Q0 0.09 -0.36 0.02 Z', '#e9b949')
    ctx.lineWidth = 0.014
    inked(ctx, 'M-0.365 -0.05 Q0 0.02 0.365 -0.05')
    for (const [x, y] of [[-0.42, -0.34], [0, -0.44], [0.42, -0.34]]) {
      ctx.beginPath()
      ctx.arc(x, y, 0.035, 0, Math.PI * 2)
      ctx.fillStyle = '#d9534f'
      ctx.fill()
      ctx.stroke()
    }
    for (const [i, [x, y]] of [[-0.56, -0.2], [0.24, -0.5], [0.55, -0.08]].entries()) {
      const twinkle = m.still ? 0.8 : Math.max(0, Math.sin(m.t * 3 + i * 2.1))
      if (twinkle > 0.05) drawDoodle(ctx, sparkle, x, y, 0.16 * twinkle, 0)
    }
  })
}

/** The cat is a whole head with moving parts: see cat.ts. */
export type DrawnAccessory = Exclude<Accessory, 'cat'>

const ACCESSORIES: Record<DrawnAccessory, typeof glasses> = { glasses, hearts, crown }

export function drawAccessory(ctx: Ctx, accessory: DrawnAccessory, face: Face, m: Moment) {
  const { unit, tilt } = measure(face.points)
  ACCESSORIES[accessory](ctx, face, unit, tilt, m)
}

/** One lens per eye. `pop` is 0 (no effect) to about 1.2 (brows up). */
export function eyeLenses(face: Face, pop: number): Lens[] {
  return AT.eyes.map(({ upper, lower }) => {
    const a = face.points[upper]
    const b = face.points[upper + AT.lidPoints - 1]
    const middle = mid(mid(a, b), mid(face.points[upper + 4], face.points[lower + 4]))
    return { ...middle, radius: Math.max(1, dist(a, b) * 1.6), strength: Math.min(0.8, 0.64 * pop) }
  })
}

/** Ink outline and lashes around the enlarged eyes: a cartoon, not a retouch. */
export function drawLashes(ctx: Ctx, face: Face, lenses: Lens[]) {
  const { unit, tilt } = measure(face.points)
  ctx.save()
  ctx.strokeStyle = INK
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  AT.eyes.forEach(({ upper, lower }, eye) => {
    const lid = (from: number) => Array.from({ length: AT.lidPoints }, (_, i) => throughLens(face.points[from + i], lenses[eye]))
    const trace = (pts: Point[], width: number) => {
      ctx.lineWidth = unit * width
      ctx.beginPath()
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.stroke()
    }
    const top = lid(upper)
    trace(top, 0.024)
    trace(lid(lower), 0.012)
    // Lashes fan out from below the eye, longest at the outer corner.
    const long = unit * 0.075
    const root = { x: lenses[eye].x - Math.sin(tilt) * unit * 0.12, y: lenses[eye].y + Math.cos(tilt) * unit * 0.12 }
    ctx.lineWidth = unit * 0.018
    for (const i of eye === 0 ? [1, 3, 5] : [3, 5, 7]) {
      const p = top[i]
      const away = Math.max(1, dist(root, p))
      const outer = eye === 0 ? 1 - i / 8 : i / 8
      const len = (long * (0.7 + outer * 0.6)) / away
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(p.x + (p.x - root.x) * len, p.y + (p.y - root.y) * len)
      ctx.stroke()
    }
  })
  ctx.restore()
}
