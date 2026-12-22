// Original doodles, drawn as SVG path data in a 100×100 box so the exact same
// shapes render in the DOM (stickers being placed, cheers) and on the export
// canvas (via Path2D). Each doodle is a stack of layers.

export interface DoodleLayer {
  d: string
  fill?: string
  stroke?: boolean // ink outline, default true
}

export interface Doodle {
  id: string
  label: string
  layers: DoodleLayer[]
}

function starPath(cx: number, cy: number, outer: number, inner: number, points = 5, wobble = 0): string {
  const parts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (i * Math.PI) / points
    const jitter = wobble * Math.sin(i * 2.3)
    const x = cx + Math.cos(a) * (r + jitter)
    const y = cy + Math.sin(a) * (r + jitter)
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return parts.join(' ') + ' Z'
}

function circlePath(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`
}

function flowerPetals(): string {
  const out: string[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    out.push(circlePath(50 + Math.cos(a) * 22, 50 + Math.sin(a) * 22, 15))
  }
  return out.join(' ')
}

export const DOODLES: Doodle[] = [
  {
    id: 'heart',
    label: 'Heart',
    layers: [
      {
        d: 'M50 86 C 22 64, 8 47, 13 30 C 18 13, 41 11, 50 30 C 58 11, 81 12, 87 29 C 92 46, 79 63, 50 86 Z',
        fill: '#d9534f',
      },
      { d: 'M27 30 Q 29 23, 36 22', stroke: true },
    ],
  },
  { id: 'star', label: 'Star', layers: [{ d: starPath(50, 54, 42, 18, 5, 2), fill: '#e9b949' }] },
  {
    id: 'sparkle',
    label: 'Sparkle',
    layers: [{ d: 'M50 6 Q 55 44, 94 50 Q 55 56, 50 94 Q 45 56, 6 50 Q 45 44, 50 6 Z', fill: '#fffdf6' }],
  },
  {
    id: 'smile',
    label: 'Smiley',
    layers: [
      { d: circlePath(50, 50, 40), fill: '#f3d36b' },
      { d: circlePath(36, 41, 4.5), fill: '#23201c' },
      { d: circlePath(64, 41, 4.5), fill: '#23201c' },
      { d: 'M30 58 Q 50 80, 70 58' },
    ],
  },
  {
    id: 'plane',
    label: 'Paper plane',
    layers: [
      { d: 'M8 52 L 92 16 L 62 86 L 47 60 Z', fill: '#fffdf6' },
      { d: 'M47 60 L 92 16' },
      { d: 'M47 60 L 44 80 L 55 69' },
    ],
  },
  {
    id: 'letter',
    label: 'Love letter',
    layers: [
      { d: 'M12 26 L 88 26 L 88 76 L 12 76 Z', fill: '#fffdf6' },
      { d: 'M12 26 L 50 55 L 88 26' },
      { d: 'M50 68 C 44 63, 41 59, 43 56 C 45 53, 49 54, 50 57 C 51 54, 55 53, 57 56 C 59 59, 56 63, 50 68 Z', fill: '#d9534f' },
    ],
  },
  {
    id: 'flower',
    label: 'Flower',
    layers: [
      { d: flowerPetals(), fill: '#f2a7b5' },
      { d: circlePath(50, 50, 12), fill: '#e9b949' },
    ],
  },
  {
    id: 'moon',
    label: 'Moon',
    layers: [{ d: 'M62 10 A 40 40 0 1 0 90 66 A 32 32 0 1 1 62 10 Z', fill: '#f3d36b' }],
  },
]

/** Cheer-only doodle (never offered as a sticker). */
export const CLAP_DOODLE: Doodle = {
  id: 'clap',
  label: 'Clap',
  layers: [
    { d: 'M30 86 Q 18 62, 26 40 Q 30 30, 36 36 L 44 54 M36 36 Q 38 24, 46 30 L 54 50 M46 30 Q 50 20, 57 28 L 62 46', fill: 'none' },
    { d: 'M62 46 Q 66 40, 72 46 Q 76 62, 66 78 Q 56 92, 30 86' },
    { d: 'M60 14 L 64 6 M72 20 L 80 14 M78 32 L 88 30' },
  ],
}

export const doodleById = (id: string) => DOODLES.find((d) => d.id === id)

/** Draw a doodle on a canvas centred at (x, y), `size` px wide. */
export function drawDoodle(
  ctx: CanvasRenderingContext2D,
  doodle: Doodle,
  x: number,
  y: number,
  size: number,
  rotationDeg = 0,
  ink = '#23201c',
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((rotationDeg * Math.PI) / 180)
  const s = size / 100
  ctx.scale(s, s)
  ctx.translate(-50, -50)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 4.5
  ctx.strokeStyle = ink
  for (const layer of doodle.layers) {
    const p = new Path2D(layer.d)
    if (layer.fill) {
      ctx.fillStyle = layer.fill
      ctx.fill(p)
    }
    if (layer.stroke !== false) ctx.stroke(p)
  }
  ctx.restore()
}
