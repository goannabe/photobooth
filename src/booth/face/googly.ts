// Googly eyes: oversized craft-shop eyes over the real ones. They follow the
// face; the pupils are loose (see pupils.ts). One simulation per camera, drawn
// into the same canvas that feeds the windows and the photo.

import { seeded } from '../sketch'
import { type Face, measure } from './draw'
import { clampReach, isShut, PUPIL, type Pupil, restingPupil, stepPupil } from './pupils'
import { AT, type Point } from './tracker'

export const GOOGLY = {
  SIZE: 0.85, // eye diameter, as a share of the distance between the eyes
  GAZE_X: 3.2, // how much a glance is exaggerated
  GAZE_Y: 5,
  GAZE_REST_Y: -0.06, // looking straight ahead, the iris sits a little above the corners
  SHUT: 0.07, // height left when closed: about a pen stroke
  LID_SPEED: 40, // per second; higher snaps shut faster
  INK: 0.11, // outline width, in eye radii
} as const

const INK = '#161616'
const WHITE = '#fffdf6'

/** A circle drawn by hand: the radius wanders a little. Seeded, so it never flickers. */
function handCircle(seed: number, wander: number): Point[] {
  const rand = seeded(seed)
  return Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2
    const r = 1 + (rand() - 0.5) * 2 * wander
    return { x: Math.cos(angle) * r, y: Math.sin(angle) * r }
  })
}

function outline(points: Point[], sx: number, sy: number): Path2D {
  const path = new Path2D()
  const at = (i: number) => points[i % points.length]
  const halfway = (i: number) => [((at(i).x + at(i + 1).x) / 2) * sx, ((at(i).y + at(i + 1).y) / 2) * sy] as const
  path.moveTo(...halfway(0))
  for (let i = 1; i <= points.length; i++) path.quadraticCurveTo(at(i).x * sx, at(i).y * sy, ...halfway(i))
  path.closePath()
  return path
}

const CASES = [handCircle(11, 0.035), handCircle(29, 0.035)]
const SECOND_PASS = [handCircle(47, 0.05), handCircle(83, 0.05)]
const PUPILS = [handCircle(5, 0.04), handCircle(17, 0.04)]

interface Eye {
  pupil: Pupil
  shut: boolean
  lid: number // 1 open, 0 shut
  at: Point | null // where the eye was last time, in canvas pixels
}

export interface GooglyEyes {
  /** Move the simulation on by dt seconds. Without a face the pupils drift back to the middle. */
  update: (face: Face | null, dt: number, calm: boolean) => void
  draw: (ctx: CanvasRenderingContext2D, face: Face, size: number) => void
  /** The face jumped (found again elsewhere): don't treat that as a head shake. */
  jumped: () => void
}

const turned = (x: number, y: number, tilt: number): Point => ({
  x: x * Math.cos(tilt) + y * Math.sin(tilt),
  y: y * Math.cos(tilt) - x * Math.sin(tilt),
})

/** Eye centres (from the irises), their radius and the head tilt, in canvas pixels. */
function anchor(face: Face) {
  const at = AT.iris.map((i) => face.points[i])
  const apart = Math.hypot(at[1].x - at[0].x, at[1].y - at[0].y)
  return { at, radius: Math.max(1, (apart * GOOGLY.SIZE) / 2), tilt: measure(face.points).tilt }
}

/** Where the irises sit between the eye corners, exaggerated. Null while both eyes are shut. */
export function gaze(face: Face, tilt: number, shut: readonly boolean[]): Point | null {
  const open = [0, 1].filter((e) => !shut[e])
  if (!open.length) return null
  let x = 0
  let y = 0
  for (const e of open) {
    const a = face.points[AT.eyes[e].upper]
    const b = face.points[AT.eyes[e].upper + AT.lidPoints - 1]
    const iris = face.points[AT.iris[e]]
    const wide = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const off = turned(iris.x - (a.x + b.x) / 2, iris.y - (a.y + b.y) / 2, tilt)
    x += off.x / wide / open.length
    y += off.y / wide / open.length
  }
  return clampReach({ x: x * GOOGLY.GAZE_X, y: (y - GOOGLY.GAZE_REST_Y) * GOOGLY.GAZE_Y })
}

export function createGooglyEyes(): GooglyEyes {
  const eyes: Eye[] = [0, 1].map(() => ({ pupil: restingPupil(), shut: false, lid: 1, at: null }))
  let target: Point = { x: 0, y: 0 }
  let owed = 0 // simulation steps not yet taken

  return {
    jumped: () => eyes.forEach((e) => (e.at = null)),

    update: (face, dt, calm) => {
      const now = face && anchor(face)
      if (face && now) {
        eyes.forEach((e, i) => (e.shut = isShut(e.shut, face.blink[i])))
        target = gaze(face, now.tilt, eyes.map((e) => e.shut)) ?? target
      } else target = { x: 0, y: 0 }

      owed += dt * PUPIL.STEPS_PER_SECOND
      const steps = Math.floor(owed)
      if (!steps) return // too soon; the next update covers this movement too
      owed -= steps
      eyes.forEach((e, i) => {
        const moved = now && e.at ? turned(now.at[i].x - e.at.x, now.at[i].y - e.at.y, now.tilt) : { x: 0, y: 0 }
        const share = now ? 1 / (now.radius * steps) : 0
        const move = { x: moved.x * share, y: moved.y * share }
        for (let s = 0; s < steps; s++) stepPupil(e.pupil, target, move, i as 0 | 1, calm)
        e.at = now ? { ...now.at[i] } : null
        e.lid += ((e.shut ? 0 : 1) - e.lid) * (1 - Math.exp((-steps / PUPIL.STEPS_PER_SECOND) * GOOGLY.LID_SPEED))
      })
    },

    draw: (ctx, face, size) => {
      const { at, radius, tilt } = anchor(face)
      const r = radius * size
      eyes.forEach((e, i) => {
        const tall = GOOGLY.SHUT + (1 - GOOGLY.SHUT) * e.lid
        const edge = outline(CASES[i], r, r * tall)
        ctx.save()
        ctx.translate(at[i].x, at[i].y)
        ctx.rotate(tilt)
        ctx.lineJoin = 'round'

        ctx.fillStyle = WHITE
        ctx.fill(edge)
        ctx.save()
        ctx.clip(edge)
        ctx.scale(1, tall) // the pupil flattens with the eye
        ctx.translate(e.pupil.x * r, e.pupil.y * r)
        ctx.fillStyle = INK
        ctx.fill(outline(PUPILS[i], r * PUPIL.SIZE, r * PUPIL.SIZE))
        ctx.fillStyle = WHITE
        ctx.beginPath()
        ctx.ellipse(-r * 0.17, -r * 0.2, r * 0.13, r * 0.1, -0.6, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()

        // The pen goes round twice, not quite in the same place.
        ctx.strokeStyle = INK
        ctx.lineWidth = r * GOOGLY.INK
        ctx.stroke(edge)
        ctx.globalAlpha *= 0.55
        ctx.lineWidth = r * GOOGLY.INK * 0.4
        ctx.stroke(outline(SECOND_PASS[i], r * 1.03, r * 1.03 * tall))
        ctx.restore()
      })
    },
  }
}
