// Canvas helpers for the hand-inked look. Everything random is seeded so both
// people's exports come out pixel-for-pixel the same.

export type Rand = () => number

/** mulberry32 — tiny deterministic PRNG. */
export function seeded(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const jitter = (rand: Rand, amount: number) => (rand() - 0.5) * 2 * amount

/** A slightly wobbly straight line, drawn as a gentle quadratic curve. */
export function sketchLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rand: Rand,
  wobble = 2,
) {
  const mx = (x1 + x2) / 2 + jitter(rand, wobble * 1.5)
  const my = (y1 + y2) / 2 + jitter(rand, wobble * 1.5)
  ctx.beginPath()
  ctx.moveTo(x1 + jitter(rand, wobble), y1 + jitter(rand, wobble))
  ctx.quadraticCurveTo(mx, my, x2 + jitter(rand, wobble), y2 + jitter(rand, wobble))
  ctx.stroke()
}

/** Rectangle outline drawn twice with small offsets, like a pen going over it again. */
export function sketchRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: Rand,
  opts: { color: string; width: number; wobble?: number; passes?: number },
) {
  ctx.save()
  ctx.strokeStyle = opts.color
  ctx.lineWidth = opts.width
  ctx.lineCap = 'round'
  const wob = opts.wobble ?? 2
  const passes = opts.passes ?? 2
  for (let p = 0; p < passes; p++) {
    if (p > 0) ctx.globalAlpha = 0.55
    const over = 6 // lines overshoot the corners a little, like ink
    sketchLine(ctx, x - over * rand(), y, x + w + over * rand(), y, rand, wob)
    sketchLine(ctx, x + w, y - over * rand(), x + w, y + h + over * rand(), rand, wob)
    sketchLine(ctx, x + w + over * rand(), y + h, x - over * rand(), y + h, rand, wob)
    sketchLine(ctx, x, y + h + over * rand(), x, y - over * rand(), rand, wob)
  }
  ctx.restore()
}

/** Short parallel strokes instead of a gradient fill. */
export function hatch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: Rand,
  color: string,
  spacing = 10,
) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  for (let i = -h; i < w; i += spacing) {
    sketchLine(ctx, x + i, y + h, x + i + h, y, rand, 1)
  }
  ctx.restore()
}
