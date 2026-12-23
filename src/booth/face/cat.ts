// The talking cat: a whole cat's head in place of the person's. It is opaque
// and sized to cover face and hair; their neck and clothes stay. The face on
// it is a small rig driven by the tracker. One per camera, drawn into the
// canvas that feeds the windows and the photo.

import { coverCrop, PHOTO_ASPECT } from '../capture'
import { headOutline, type HeadPose, latch, MEOW, meowAt, meowSpot, poseHead, steady, toHead } from './catHead'
import { lipAt, type MouthShape, mouthShape } from './catMouth'
import { type Face, inked, measure } from './draw'
import { gaze } from './googly'
import { isShut, type Pupil, restingPupil, stepPupil } from './pupils'
import { AT, type Point } from './tracker'

/** Everything that makes one cat look different from another. */
export interface Coat {
  ink: string
  fur: string
  cream: string // muzzle and chin
  stripes: string | null
  /** Blotches, in head units: for a calico. */
  patches: { colour: string; x: number; y: number; rx: number; ry: number; turn: number }[]
  innerEar: string
  nose: string
  iris: string
}

export const TABBY: Coat = {
  ink: '#161616',
  fur: '#f2a65a',
  cream: '#fff6e3',
  stripes: '#cf7429',
  patches: [],
  innerEar: '#f9a8c9',
  nose: '#f28ba8',
  iris: '#a9cf6b',
}

const PAPER = '#fffdf6'
const INSIDE = '#33191f'
const TONGUE = '#f08fb0'

export const CAT = {
  EYES: { x: 0.31, y: 0, rx: 0.185, ry: 0.195 },
  NOSE_Y: 0.25,
  MOUTH_Y: 0.36,
  MOUTH_SIZE: 1.45, // against the mouth of a person's size, so talking reads on a small strip
  SLIDE_X: 0.2, // how far the features slide when the head turns or nods
  SLIDE_Y: 0.12,
  WHISKER: 0.46,
  SWING: 0.42, // travel of a whisker tip at full stretch
  SWING_SIZE: 0.19, // head travel (face widths) that counts as one unit of shake
  EAR_LEAN: 0.3,
  EASE: 11, // per second: how fast ears and mood follow the face
  LID_SPEED: 32,
  TWITCH_EVERY: [2.5, 6], // seconds
  TWITCH_FOR: 0.38,
  BUBBLE: 0.62, // width
} as const

type Ctx = CanvasRenderingContext2D
type Two<T> = [T, T] // left, right of the unmirrored picture

export interface Cat {
  update: (face: Face, dt: number, calm: boolean) => void
  /** `mirrored`: the picture will be shown flipped, so write "meow!" backwards. */
  draw: (ctx: Ctx, face: Face, mirrored: boolean) => void
  /** No face, or it turned up somewhere else: the next movement is not a head shake. */
  jumped: () => void
}

interface Mood {
  jaw: number
  smile: number
  pucker: number
  perk: number // 0–1, as are the rest
  cross: number
  lids: Two<number> // 1 open
  look: Point
  twitch: Two<number> // radians
}

const SIDES = [-1, 1] as const

function poseOf(face: Face): HeadPose {
  const p = (i: number) => face.points[i]
  return poseHead(
    { top: p(AT.brow), chin: p(AT.chin), sideL: p(AT.sideL), sideR: p(AT.sideR), nose: p(AT.nose), lip: p(AT.lipTop) },
    measure(face.points).tilt,
  )
}

function trace(points: Point[]): Path2D {
  const path = new Path2D()
  points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)))
  return path
}

function ear(ctx: Ctx, coat: Coat, pose: HeadPose, mood: Mood, i: 0 | 1, shadow: () => void) {
  const dip = 1 - mood.lids[i]
  ctx.save()
  // Ears are at the back of the head, so they slide against the turn.
  ctx.translate(-pose.yaw * 0.06, 0)
  ctx.scale(SIDES[i], 1)
  ctx.translate(pose.half * (0.56 + mood.cross * 0.14), -pose.up * (0.7 - mood.cross * 0.1) + dip * 0.05 + pose.pitch * 0.05)
  ctx.rotate(CAT.EAR_LEAN + mood.cross * 0.75 + dip * 0.16 - mood.perk * 0.17 + mood.twitch[i])
  ctx.scale(1, 1 + mood.perk * 0.12 - mood.cross * 0.2)
  const edge = 'M-0.25 0.16 C-0.25 -0.12 -0.13 -0.38 0.03 -0.53 C0.18 -0.4 0.29 -0.14 0.28 0.2'
  ctx.save()
  shadow()
  ctx.fillStyle = coat.fur
  ctx.fill(new Path2D(`${edge} Z`))
  ctx.restore()
  ctx.fillStyle = coat.innerEar
  ctx.fill(new Path2D('M-0.14 0.12 C-0.13 -0.12 -0.07 -0.27 0.03 -0.38 C0.13 -0.27 0.19 -0.1 0.18 0.14 Z'))
  ctx.lineWidth = 0.032
  inked(ctx, edge)
  ctx.lineWidth = 0.015
  inked(ctx, 'M-0.09 -0.01 Q-0.06 -0.09 -0.02 -0.15 M-0.01 -0.02 Q0.02 -0.1 0.03 -0.18 M0.24 -0.16 Q0.17 -0.35 0.055 -0.48')
  ctx.restore()
}

/** Tapered brush strokes: forehead, crown and cheeks. */
function markings(ctx: Ctx, coat: Coat, pose: HeadPose) {
  ctx.save()
  // Painted on the fur, which is nearer the axis than the nose: slide less.
  ctx.translate(pose.yaw * CAT.SLIDE_X * 0.6, pose.pitch * CAT.SLIDE_Y * 0.6)
  for (const p of coat.patches) {
    ctx.fillStyle = p.colour
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, p.rx, p.ry, p.turn, 0, Math.PI * 2)
    ctx.fill()
  }
  if (coat.stripes) {
    ctx.fillStyle = coat.stripes
    const top = -pose.up * 1.05
    ctx.fill(new Path2D(`M-0.055 ${top} Q-0.05 -0.5 0.004 -0.3 Q0.055 -0.52 0.06 ${top} Z`))
    for (const side of SIDES) {
      ctx.save()
      ctx.scale(side, 1)
      ctx.fill(new Path2D(`M0.15 ${top} Q0.19 -0.52 0.13 -0.34 Q0.27 -0.5 0.27 ${top} Z`))
      ctx.fill(new Path2D(`M0.37 ${top} Q0.36 -0.55 0.29 -0.42 Q0.44 -0.5 0.5 ${top} Z`))
      for (const [y, long] of [[0.04, 0.24], [0.2, 0.3], [0.37, 0.25]]) {
        const out = pose.half * 1.25
        ctx.fill(new Path2D(`M${out} ${y - 0.06} Q${out - long * 0.7} ${y - 0.04} ${out - long - 0.08} ${y + 0.035} Q${out - long * 0.6} ${y + 0.05} ${out} ${y + 0.045} Z`))
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

function eye(ctx: Ctx, coat: Coat, pose: HeadPose, mood: Mood, i: 0 | 1) {
  const { rx, ry } = CAT.EYES
  const side = SIDES[i]
  const open = mood.lids[i] * (1 - mood.cross * 0.35)
  ctx.save()
  // The eye on the far side of a turned head is narrower.
  ctx.translate(side * CAT.EYES.x * (1 - 0.12 * Math.max(0, pose.yaw * side)), CAT.EYES.y)
  ctx.scale(side * (1 - 0.28 * Math.max(0, pose.yaw * side)), 1)

  // Two lids over the same corners, the outer one higher. The top lid slides
  // down to meet the bottom one, so a shut eye is a contented curve.
  const xs = Array.from({ length: 21 }, (_, n) => -1 + n / 10)
  const line = (u: number) => -0.035 * u
  const low = xs.map((u) => ({ x: u * rx, y: line(u) + ry * 0.86 * (1 - u * u) ** 0.6 }))
  const high = xs.map((u, n) => {
    const top = line(u) - ry * (1 - u * u) ** 0.6 + mood.cross * 0.07 * (0.5 - u * 0.5)
    return { x: u * rx, y: low[n].y + (Math.min(top, low[n].y) - low[n].y) * open }
  })

  if (open > 0.04) {
    const hole = trace([...high, ...[...low].reverse()])
    hole.closePath()
    ctx.fillStyle = PAPER
    ctx.fill(hole)
    ctx.save()
    ctx.clip(hole)
    // Undo the per-side flip: a glance goes the same way in both eyes.
    ctx.scale(side, 1)
    ctx.translate(mood.look.x * 0.17, mood.look.y * 0.12)
    ctx.fillStyle = coat.iris
    ctx.beginPath()
    ctx.ellipse(0, 0, rx * 0.84, ry * 0.9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 0.014
    ctx.stroke()
    ctx.fillStyle = coat.ink
    ctx.beginPath()
    ctx.ellipse(0, 0, rx * 0.42, ry * 0.72, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = PAPER
    ctx.beginPath()
    ctx.ellipse(-0.045, -0.065, 0.036, 0.042, 0, 0, Math.PI * 2)
    ctx.ellipse(0.04, 0.06, 0.016, 0.018, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.lineWidth = 0.018
  ctx.stroke(trace(low))
  ctx.lineWidth = 0.034
  ctx.stroke(trace(high))
  ctx.restore()
}

/** Hand-placed: height, lean, length and wobble for the three on each side. */
const WHISKERS = [
  { y: -0.055, lean: -0.2, long: 0.94, bow: -0.026 },
  { y: 0.005, lean: 0.02, long: 1.06, bow: 0.02 },
  { y: 0.06, lean: 0.24, long: 0.9, bow: 0.03 },
]

function whiskers(ctx: Ctx, side: -1 | 1, root: number, swing: Point) {
  ctx.lineWidth = 0.017
  WHISKERS.forEach((w, i) => {
    const reach = CAT.WHISKER * w.long
    const loose = CAT.SWING * (1 - i * 0.12)
    // The root is held, so the tip lags and the middle bends after it. A
    // sideways shake also flicks the tips, or it would hardly show.
    const dx = swing.x * loose * 0.4
    const dy = (swing.y + side * swing.x * 0.55) * loose
    const at = (t: number, bow: number) =>
      `${side * (root + reach * Math.cos(w.lean) * t) + dx * t * t} ${w.y + reach * Math.sin(w.lean) * t + dy * t * t + bow}`
    inked(ctx, `M${at(0, 0)} Q${at(0.28, w.bow)} ${at(0.52, w.bow * 0.35)} T${at(1, 0)}`)
    ctx.beginPath()
    ctx.arc(side * (root - 0.05 - (i % 2) * 0.025), w.y, 0.012, 0, Math.PI * 2)
    ctx.fillStyle = ctx.strokeStyle
    ctx.fill()
  })
}

function mouth(ctx: Ctx, m: MouthShape) {
  const along = (to: number) => Array.from({ length: 25 }, (_, i) => -to + (i / 24) * 2 * to).map((x) => ({ x, y: lipAt(m, x) }))
  if (m.open > 0.004) {
    const g = m.gape
    const y = lipAt(m, g)
    const floor = m.open + m.droop * 0.6
    const hole = trace(along(g))
    hole.bezierCurveTo(g * 1.1, y + (floor - y) * 0.7, g * 0.6, floor, 0, floor)
    hole.bezierCurveTo(-g * 0.6, floor, -g * 1.1, y + (floor - y) * 0.7, -g, y)
    ctx.fillStyle = INSIDE
    ctx.fill(hole)
    ctx.save()
    ctx.clip(hole)
    ctx.fillStyle = TONGUE
    ctx.beginPath()
    ctx.ellipse(0.004, floor + 0.012, g * 0.68, Math.min(0.1, m.open * 0.5), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.lineWidth = 0.018
    ctx.stroke(hole)
  }
  ctx.lineWidth = 0.022
  ctx.stroke(trace(along(m.width)))
}

/** The whole head. Origin at the middle of the head, one unit per face width, upright. */
function head(ctx: Ctx, coat: Coat, base: HeadPose, mood: Mood, swings: Pupil[]) {
  const m = mouthShape(mood.jaw, mood.smile, mood.pucker)
  // Features ride a little higher on a taller head, to keep the forehead in check.
  const slide = { x: base.yaw * CAT.SLIDE_X, y: base.pitch * CAT.SLIDE_Y - (base.up - 0.8) * 0.28 }
  const mouthFloor = CAT.MOUTH_Y + slide.y * 1.15 + m.open * CAT.MOUTH_SIZE
  // The jaw drops with the mouth, whatever the person's own chin does.
  const pose = { ...base, down: Math.max(base.down, mouthFloor + 0.13) }

  const shadow = () => {
    ctx.shadowColor = 'rgba(22, 22, 22, 0.38)'
    ctx.shadowBlur = pose.unit * 0.09
    ctx.shadowOffsetY = pose.unit * 0.035
  }
  ctx.strokeStyle = coat.ink
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ear(ctx, coat, pose, mood, 0, shadow)
  ear(ctx, coat, pose, mood, 1, shadow)

  const edge = trace(headOutline(pose))
  edge.closePath()
  ctx.save()
  shadow()
  ctx.fillStyle = coat.fur
  ctx.fill(edge)
  ctx.restore()

  ctx.save()
  ctx.clip(edge)
  markings(ctx, coat, pose)
  // cream from the muzzle down over the chin
  ctx.fillStyle = coat.cream
  ctx.beginPath()
  ctx.ellipse(slide.x, pose.down * 0.98, 0.36, pose.down * 0.98 - CAT.MOUTH_Y - slide.y, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.lineWidth = 0.034
  ctx.stroke(edge)
  // The pen goes round twice, not quite in the same place.
  ctx.save()
  ctx.scale(1.012, 0.99)
  ctx.globalAlpha *= 0.5
  ctx.lineWidth = 0.012
  ctx.stroke(edge)
  ctx.restore()

  ctx.save()
  ctx.translate(slide.x, slide.y)
  eye(ctx, coat, pose, mood, 0)
  eye(ctx, coat, pose, mood, 1)
  ctx.restore()

  // The muzzle sticks out furthest, so it slides furthest.
  ctx.save()
  ctx.translate(slide.x * 1.3, slide.y * 1.15)
  ctx.fillStyle = coat.cream
  const wide = Math.max(0.19, m.width * CAT.MOUTH_SIZE - 0.01)
  ctx.beginPath()
  for (const side of SIDES) {
    ctx.moveTo(side * 0.13 + wide, CAT.MOUTH_Y)
    ctx.ellipse(side * 0.13, CAT.MOUTH_Y, wide, 0.135, 0, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.save()
  ctx.translate(0, CAT.MOUTH_Y)
  const root = Math.max(0.27, m.width * CAT.MOUTH_SIZE + 0.1) // clear of a grin
  whiskers(ctx, -1, root, swings[0])
  whiskers(ctx, 1, root, swings[1])
  ctx.scale(CAT.MOUTH_SIZE, CAT.MOUTH_SIZE)
  mouth(ctx, m)
  ctx.restore()
  ctx.lineWidth = 0.026
  inked(ctx, `M0 ${CAT.NOSE_Y + 0.05} Q0.008 ${CAT.NOSE_Y + 0.08} 0 ${CAT.MOUTH_Y}`)
  ctx.translate(0, CAT.NOSE_Y)
  inked(ctx, 'M-0.095 -0.045 Q0 -0.075 0.097 -0.046 Q0.088 0.016 0.004 0.066 Q-0.086 0.018 -0.095 -0.045 Z', coat.nose)
  ctx.strokeStyle = PAPER
  ctx.lineWidth = 0.017
  inked(ctx, 'M-0.05 -0.03 L-0.018 -0.038')
  ctx.restore()
}

function bubble(ctx: Ctx, coat: Coat, pose: HeadPose, age: number, calm: boolean, mirrored: boolean) {
  const look = meowAt(age, calm)
  if (!look) return
  const { width, height } = ctx.canvas
  // Keep to the part that ends up in the windows and on the strip.
  const crop = coverCrop(width, height, PHOTO_ASPECT)
  const spot = meowSpot(pose, crop.x, crop.x + crop.w, crop.y, CAT.BUBBLE, mirrored ? -1 : 1)
  if (!spot) return
  ctx.save()
  ctx.globalAlpha *= look.alpha
  ctx.translate(spot.x, spot.y)
  const size = pose.unit * CAT.BUBBLE * spot.size
  ctx.scale(size * look.x, size * look.y)
  ctx.lineWidth = 0.035
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = coat.ink
  ctx.save()
  ctx.scale(spot.side, 1) // the tail points back at the cat
  inked(ctx, 'M-0.24 0.22 Q-0.34 0.38 -0.47 0.42 Q-0.43 0.28 -0.4 0.16 Q-0.52 0.02 -0.42 -0.14 Q-0.27 -0.31 0.03 -0.29 Q0.38 -0.3 0.47 -0.08 Q0.5 0.17 0.25 0.24 Q0 0.3 -0.24 0.22 Z', PAPER)
  ctx.restore()
  if (mirrored) ctx.scale(-1, 1)
  ctx.rotate(-0.07)
  ctx.fillStyle = coat.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Tiny font sizes get rounded by some browsers, so draw it large and shrink.
  ctx.scale(0.01, 0.01)
  ctx.font = "29px 'Patrick Hand', 'Comic Sans MS', cursive"
  ctx.fillText('meow!', 0, 0, 80)
  ctx.restore()
}

const wait = () => CAT.TWITCH_EVERY[0] + Math.random() * (CAT.TWITCH_EVERY[1] - CAT.TWITCH_EVERY[0])

export function createCat(coat: Coat = TABBY): Cat {
  const swings = [restingPupil(), restingPupil()]
  const mood: Mood = { jaw: 0, smile: 0, pucker: 0, perk: 0, cross: 0, lids: [1, 1], look: { x: 0, y: 0 }, twitch: [0, 0] }
  const shut: Two<boolean> = [false, false]
  let happy = false
  let annoyed = false
  let wailing = false
  let meowed = Number.NEGATIVE_INFINITY // when the last bubble appeared
  let t = 0
  let twitchAt = wait()
  let twitcher: 0 | 1 = 0
  let nose: Point | null = null // last time, in canvas pixels
  let owed = 0
  let reduced = false
  let sheet: HTMLCanvasElement | null = null // only needed while fading

  const paint = (ctx: Ctx, face: Face, mirrored: boolean) => {
    const pose = poseOf(face)
    ctx.save()
    ctx.translate(pose.at.x, pose.at.y)
    ctx.rotate(pose.tilt)
    ctx.scale(pose.unit, pose.unit)
    head(ctx, coat, pose, mood, swings)
    ctx.restore()
    bubble(ctx, coat, pose, t - meowed, reduced, mirrored)
  }

  return {
    jumped: () => (nose = null),

    update: (face, dt, calm) => {
      t += dt
      reduced = calm
      const { tilt } = measure(face.points)
      const ease = 1 - Math.exp(-dt * CAT.EASE)

      mood.jaw = steady(mood.jaw, face.jaw)
      mood.smile = steady(mood.smile, face.smile)
      mood.pucker = steady(mood.pucker, face.pucker)
      happy = latch(happy, face.smile, 0.4, 0.25)
      annoyed = latch(annoyed, face.scrunch, 0.45, 0.3)
      mood.perk += ((happy ? 1 : 0) - mood.perk) * ease
      mood.cross += ((annoyed ? 1 : 0) - mood.cross) * ease
      for (const i of [0, 1] as const) {
        shut[i] = isShut(shut[i], face.blink[i])
        mood.lids[i] += ((shut[i] ? 0 : 1) - mood.lids[i]) * (1 - Math.exp(-dt * CAT.LID_SPEED))
      }
      const aim = gaze(face, tilt, shut)
      if (aim) {
        mood.look.x += (aim.x - mood.look.x) * ease
        mood.look.y += (aim.y - mood.look.y) * ease
      }

      const wide = latch(wailing, face.jaw, MEOW.OPEN, MEOW.CLOSE)
      if (wide && !wailing && t - meowed > MEOW.COOLDOWN) meowed = t
      wailing = wide

      const now = face.points[AT.nose]
      const { unit } = poseOf(face)
      const moved = nose ? toHead(now, nose, unit, tilt) : { x: 0, y: 0 }

      // One ear flicks now and then, but only on a head that is keeping still.
      if (calm || Math.hypot(moved.x, moved.y) > 0.03) twitchAt = Math.max(twitchAt, t + 1)
      const into = (t - twitchAt) / CAT.TWITCH_FOR
      mood.twitch = [0, 0]
      if (into > 1) {
        twitchAt = t + wait()
        twitcher = Math.random() < 0.5 ? 0 : 1
      } else if (into > 0) mood.twitch[twitcher] = Math.sin(into * Math.PI * 4) * 0.2 * (1 - into)

      owed += dt * 60
      const steps = Math.floor(owed)
      if (!steps) return
      owed -= steps
      nose = { ...now }
      const share = 1 / (CAT.SWING_SIZE * steps)
      swings.forEach((s, i) => {
        // The googly-eye spring, resting in the middle. Reduced motion: held still.
        if (calm) Object.assign(s, restingPupil())
        else for (let n = 0; n < steps; n++) stepPupil(s, { x: 0, y: 0 }, { x: moved.x * share, y: moved.y * share }, i as 0 | 1, false)
      })
    },

    draw: (ctx, face, mirrored) => {
      if (ctx.globalAlpha >= 1) return paint(ctx, face, mirrored)
      // Fading: flatten it first, or the layers would show through each other.
      sheet ??= document.createElement('canvas')
      sheet.width = ctx.canvas.width // also wipes it
      sheet.height = ctx.canvas.height
      paint(sheet.getContext('2d')!, face, mirrored)
      ctx.drawImage(sheet, 0, 0)
    },
  }
}
