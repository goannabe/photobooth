// Loose googly-eye pupils: each one is a small weight on a spring inside a
// round case. No drawing and no camera here, so it can be unit-tested.
// Distances are in eye radii, in the eye's own frame (x along the eye line).

import type { Point } from './tracker'

/** All the feel lives here. "Per step" means per 1/60 s, whatever the frame rate. */
export const PUPIL = {
  STEPS_PER_SECOND: 60,
  STIFFNESS: 0.055, // pull towards the target, per step
  DAMPING: 0.82, // speed kept per step; below 1 it settles, above about 0.65 it overshoots
  OFFBEAT: 0.3, // how much softer the second eye's spring is, so the two drift out of step
  RATTLE: 0.3, // pupil speed gained, backwards, per eye radius the head moves
  RATTLE_FROM: 0.025, // head movement per step (in radii) too small to shake anything
  BOUNCE: 0.5, // speed kept when a pupil hits the rim
  SIZE: 0.52, // pupil radius
  REACH: 0.4, // furthest a pupil's centre may get from the middle: SIZE + REACH < 1
  // reduced motion: follows the gaze without overshooting, and hardly rattles
  CALM_DAMPING: 0.6,
  CALM_RATTLE: 0.05,
} as const

export interface Pupil extends Point {
  vx: number
  vy: number
}

export const restingPupil = (): Pupil => ({ x: 0, y: 0, vx: 0, vy: 0 })

/** Shorten a vector to at most `reach`. */
export function clampReach(p: Point, reach: number = PUPIL.REACH): Point {
  const far = Math.hypot(p.x, p.y)
  return far > reach ? { x: (p.x / far) * reach, y: (p.y / far) * reach } : { x: p.x, y: p.y }
}

/** One step of the spring. `move` is how far the eye itself travelled during it. */
export function stepPupil(p: Pupil, target: Point, move: Point, eye: 0 | 1, calm: boolean) {
  const stiffness = PUPIL.STIFFNESS * (eye ? 1 - PUPIL.OFFBEAT : 1)
  const damping = calm ? PUPIL.CALM_DAMPING : PUPIL.DAMPING
  const speed = Math.hypot(move.x, move.y)
  const shake = speed > PUPIL.RATTLE_FROM ? (1 - PUPIL.RATTLE_FROM / speed) * (calm ? PUPIL.CALM_RATTLE : PUPIL.RATTLE) : 0
  const aim = clampReach(target)
  p.vx = (p.vx + (aim.x - p.x) * stiffness - move.x * shake) * damping
  p.vy = (p.vy + (aim.y - p.y) * stiffness - move.y * shake) * damping
  p.x += p.vx
  p.y += p.vy
  const far = Math.hypot(p.x, p.y)
  if (far <= PUPIL.REACH) return
  // Hit the rim: stop there and bounce back off it, still sliding along it.
  const nx = p.x / far
  const ny = p.y / far
  p.x = nx * PUPIL.REACH
  p.y = ny * PUPIL.REACH
  const into = p.vx * nx + p.vy * ny
  if (into > 0) {
    p.vx -= nx * into * (1 + PUPIL.BOUNCE)
    p.vy -= ny * into * (1 + PUPIL.BOUNCE)
  }
}

export const BLINK = { SHUT_ABOVE: 0.5, OPEN_BELOW: 0.35 } as const

/** Two thresholds, so a half-closed eye doesn't flutter between open and shut. */
export const isShut = (wasShut: boolean, blink: number) => blink > (wasShut ? BLINK.OPEN_BELOW : BLINK.SHUT_ABOVE)
