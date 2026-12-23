// The cat's mouth as numbers: how the person's jaw, smile and pucker blend into
// one shape. Pure, so it can be unit-tested. Lengths are in face widths, from
// the middle of the ω, y downwards.

export const MOUTH = {
  JAW_FROM: 0.04, // jawOpen below this still counts as closed
  JAW_FULL: 0.6, // and at this the cat's mouth is wide open
  SMILE_FROM: 0.15,
  SMILE_FULL: 0.8,
  PUCKER_FROM: 0.45, // a resting mouth can score up to about here
  PUCKER_FULL: 0.9,
  WIDTH: 0.13, // half the width of a resting ω
  GRIN: 0.5, // how much wider a full grin is
  LIFT: 0.05, // how far a full grin raises the corners
  DROOP: 0.05, // depth of the ω's two curves
  DROP: 0.23, // how far a wide-open mouth reaches below the ω
  SMALL_O: 0.055, // and how far a closed-jaw pucker does
} as const

export interface MouthShape {
  width: number // half-width of the ω
  lift: number // corners up
  droop: number
  open: number // height of the opening, 0 when closed
  gape: number // half-width of the opening
}

/** 0 up to `from`, 1 from `full`, easing in and out so nothing switches. */
function ramp(v: number, from: number, full: number) {
  const x = Math.min(1, Math.max(0, (v - from) / (full - from)))
  return x * x * (3 - 2 * x)
}

export function mouthShape(jaw: number, smile: number, pucker: number): MouthShape {
  // Opening is not eased at the start: quiet talking should show.
  const wide = Math.min(1, Math.max(0, (jaw - MOUTH.JAW_FROM) / (MOUTH.JAW_FULL - MOUTH.JAW_FROM))) ** 0.8
  // Dropping the jaw also scores as a pucker, so it counts for less then.
  const small = ramp(pucker, MOUTH.PUCKER_FROM, MOUTH.PUCKER_FULL) * (1 - 0.8 * wide)
  const grin = ramp(smile, MOUTH.SMILE_FROM, MOUTH.SMILE_FULL) * (1 - small)
  const width = MOUTH.WIDTH * (1 + MOUTH.GRIN * grin) * (1 - 0.5 * small)
  const open = Math.max(wide * MOUTH.DROP * (1 - 0.45 * small), small * MOUTH.SMALL_O)
  return {
    width,
    lift: MOUTH.LIFT * grin,
    droop: MOUTH.DROOP * (1 - 0.6 * small),
    open,
    // A pucker opens as a round "o"; otherwise the opening spreads with the ω.
    gape: width * (0.68 + 0.26 * wide) * (1 - small) + Math.min(width * 0.9, 0.045 + open * 0.3) * small,
  }
}

/** Height of the ω at x: a point in the middle, a curve each side, ends that lift with a grin. */
export function lipAt(m: MouthShape, x: number) {
  const u = Math.min(1, Math.abs(x) / m.width)
  return m.droop * 4 * u * (1 - u) - m.lift * u * u
}
