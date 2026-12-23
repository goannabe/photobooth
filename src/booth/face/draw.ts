// The inked accessories. Everything is drawn in "face units" (1 = the width of
// the face) around an anchor on the face, tilted with the head. Pure functions
// of the face and the time, so a still caught mid-animation looks finished.

import { doodleById, drawDoodle } from '../doodles'
import { type Lens, throughLens } from './eyeWarp'
import type { Accessory } from './looks'
import { AT, type FacePoints, type Point } from './tracker'

const INK = '#161616'
const PINK = '#f9a8c9'

export interface Face {
  points: FacePoints // in canvas pixels
  smile: number
  brows: number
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

const inked = (ctx: Ctx, d: string, fill?: string) => {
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

function cat(ctx: Ctx, face: Face, unit: number, tilt: number, m: Moment) {
  // a quick double flick every few seconds, one ear at a time
  const flick = (offset: number) => {
    const p = (m.t + offset) % 3.2
    return m.still || p > 0.4 ? 0 : Math.sin((p / 0.4) * Math.PI * 4) * 0.13
  }
  onFace(ctx, face.points[AT.brow], unit, tilt, () => {
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      ctx.translate(0.34, -0.05)
      ctx.rotate(0.22 + flick(side === 1 ? 0 : 1.7))
      inked(ctx, 'M-0.17 0.03 Q-0.12 -0.22 0.02 -0.38 Q0.15 -0.2 0.17 0.05 Q0 -0.03 -0.17 0.03 Z', '#3a3532')
      ctx.lineWidth = 0.012
      inked(ctx, 'M-0.09 -0.03 Q-0.06 -0.17 0.02 -0.27 Q0.09 -0.15 0.1 -0.01 Q0 -0.06 -0.09 -0.03 Z', PINK)
      ctx.restore()
    }
  })
  const wiggle = m.still ? 0 : Math.sin(m.t * 22) * 0.09 * face.smile
  onFace(ctx, face.points[AT.nose], unit, tilt, () => {
    inked(ctx, 'M-0.06 -0.03 Q0 -0.055 0.06 -0.03 Q0.045 0.03 0 0.045 Q-0.045 0.03 -0.06 -0.03 Z', PINK)
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.scale(side, 1)
      ctx.lineWidth = 0.014
      for (const [i, angle] of [-0.2, 0.02, 0.24].entries()) {
        ctx.save()
        ctx.translate(0.19, 0.06 + i * 0.035)
        ctx.rotate(angle - face.smile * 0.15 + wiggle * (i % 2 ? -1 : 1))
        inked(ctx, 'M0 0 Q0.16 -0.025 0.33 0.015')
        ctx.restore()
      }
      ctx.restore()
    }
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

const ACCESSORIES: Record<Accessory, typeof cat> = { cat, hearts, crown }

export function drawAccessory(ctx: Ctx, accessory: Accessory, face: Face, m: Moment) {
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
