// Frame designs as data (SPEC §9). Each design decorates the same strip layout;
// the preview and the export both go through compose.ts, so they always match.

import { DOODLES, drawDoodle } from './doodles'
import { type Rand, jitter, seeded, sketchLine } from './sketch'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Strip geometry. Every photo is a full 780×585 (4:3) cell.
 * - Turns, 4 photos: one column, one photo per row (classic 900px strip).
 * - Turns, 6 photos: two columns × 3 rows, read left to right.
 * - Together: each frame is a row of two photos (host left, guest right).
 */
export interface StripLayout {
  width: number
  height: number
  frames: number
  rows: number
  columns: 1 | 2
  /** Photos in one frame: 2 in together mode (host + guest), otherwise 1. */
  photosPerFrame: 1 | 2
  showText: boolean
  footerTop: number
  footerH: number
}

const PAD = 60
const CELL_W = 780
const CELL_H = 585
const GAP = 36
const FOOTER_TEXT = 312
const FOOTER_PLAIN = 90

export function stripLayout(frames: number, mode: 'turns' | 'together', showText: boolean): StripLayout {
  const together = mode === 'together'
  const columns = together || frames === 6 ? 2 : 1
  const rows = together ? frames : Math.ceil(frames / columns)
  const footerTop = PAD + rows * CELL_H + (rows - 1) * GAP
  const footerH = showText ? FOOTER_TEXT : FOOTER_PLAIN
  return {
    width: PAD * 2 + columns * CELL_W + (columns - 1) * GAP,
    height: footerTop + footerH,
    frames,
    rows,
    columns,
    photosPerFrame: together ? 2 : 1,
    showText,
    footerTop,
    footerH,
  }
}

const cell = (row: number, col: number): Rect => ({ x: PAD + col * (CELL_W + GAP), y: PAD + row * (CELL_H + GAP), w: CELL_W, h: CELL_H })

/** Photo rectangles for frame `f`: [host, guest] in together mode, else one. */
export function frameRects(L: StripLayout, f: number): Rect[] {
  if (L.photosPerFrame === 2) return [cell(f, 0), cell(f, 1)]
  return [cell(Math.floor(f / L.columns), f % L.columns)]
}

/** Every photo rectangle on the strip. */
export const allCells = (L: StripLayout): Rect[] => Array.from({ length: L.frames }, (_, f) => frameRects(L, f)).flat()

export interface FrameDesign {
  id: string
  name: string
  paper: string // strip background
  ink: string // lines + caption
  stamp: string // date-stamp colour
  slotEmpty: string // empty photo slot
  photoBorder: boolean
  stripBorder: boolean
  drawBehind?: (ctx: CanvasRenderingContext2D, rand: Rand, L: StripLayout) => void
  drawFront?: (ctx: CanvasRenderingContext2D, rand: Rand, L: StripLayout) => void
}

const doodle = (id: string) => DOODLES.find((d) => d.id === id)!

/** Random points that land in the margins/gaps/footer corners, never on a photo or the caption. */
function decorPoints(L: StripLayout, rand: Rand, baseCount: number, keepOut = 10): { x: number; y: number }[] {
  // Decorations live in the margins, which grow with the strip's perimeter.
  const count = Math.round(baseCount * ((L.width + L.height) / (900 + 2820)))
  const cells = allCells(L)
  const pts: { x: number; y: number }[] = []
  let guard = 0
  while (pts.length < count && guard++ < count * 400) {
    const x = rand() * L.width
    const y = rand() * L.height
    const onPhoto = cells.some((r) => x > r.x - keepOut && x < r.x + r.w + keepOut && y > r.y - keepOut && y < r.y + r.h + keepOut)
    const onCaption = L.showText && y > L.footerTop + 30 && y < L.footerTop + 230 && x > 140 && x < L.width - 140
    const offEdge = x < 14 || x > L.width - 14 || y < 14 || y > L.height - 14
    if (!onPhoto && !onCaption && !offEdge) pts.push({ x, y })
  }
  return pts
}

function scatter(ctx: CanvasRenderingContext2D, L: StripLayout, rand: Rand, ids: string[], count: number, size: [number, number], ink: string) {
  for (const p of decorPoints(L, rand, count, 4 + size[1] / 2)) {
    const id = ids[Math.floor(rand() * ids.length)]
    drawDoodle(ctx, doodle(id), p.x, p.y, size[0] + rand() * (size[1] - size[0]), jitter(rand, 25), ink)
  }
}

function sprocketHoles(ctx: CanvasRenderingContext2D, L: StripLayout, color: string) {
  ctx.save()
  ctx.fillStyle = color
  for (let y = 26; y < L.height - 40; y += 58) {
    for (const x of [18, L.width - 18 - 22]) {
      ctx.beginPath()
      ctx.roundRect(x, y, 22, 30, 5)
      ctx.fill()
    }
  }
  ctx.restore()
}

function airmailBorder(ctx: CanvasRenderingContext2D, L: StripLayout) {
  const band = 22
  const stripe = 34
  ctx.save()
  // Clip to the border band only.
  ctx.beginPath()
  ctx.rect(0, 0, L.width, L.height)
  ctx.rect(band, band, L.width - band * 2, L.height - band * 2)
  ctx.clip('evenodd')
  const colours = ['#c0392b', '#fffdf6', '#2f5f8a', '#fffdf6']
  let i = 0
  for (let d = -L.height; d < L.width + L.height; d += stripe / 2) {
    ctx.fillStyle = colours[i++ % 4]
    ctx.beginPath()
    ctx.moveTo(d, 0)
    ctx.lineTo(d + stripe / 2, 0)
    ctx.lineTo(d + stripe / 2 + L.height, L.height)
    ctx.lineTo(d + L.height, L.height)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function postmark(ctx: CanvasRenderingContext2D, rand: Rand, x: number, y: number, ink: string) {
  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.75
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(x, y, 62, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, 50, 0, Math.PI * 2)
  ctx.stroke()
  ctx.font = '20px "Special Elite"'
  ctx.textAlign = 'center'
  ctx.fillText('AIR MAIL', x, y - 4)
  ctx.fillText('♥ ♥ ♥', x, y + 20)
  // wavy cancellation lines
  for (let k = 0; k < 4; k++) {
    const ly = y - 30 + k * 20
    ctx.beginPath()
    for (let t = 0; t <= 150; t += 6) {
      const px = x + 70 + t
      const py = ly + Math.sin(t / 12 + k) * 5 + jitter(rand, 0.8)
      if (t === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
  ctx.restore()
}

function bunting(ctx: CanvasRenderingContext2D, L: StripLayout, rand: Rand, ink: string) {
  const colours = ['#d9534f', '#e9b949', '#4a7fa5', '#3f9e4d', '#f2a7b5']
  ctx.save()
  ctx.strokeStyle = ink
  ctx.lineWidth = 2.5
  ctx.lineJoin = 'round'
  sketchLine(ctx, 20, 14, L.width - 20, 14, rand, 1.5)
  for (let i = 0, x = 34; x < L.width - 50; x += 46, i++) {
    ctx.fillStyle = colours[i % colours.length]
    ctx.beginPath()
    ctx.moveTo(x, 15)
    ctx.lineTo(x + 36, 15)
    ctx.lineTo(x + 18 + jitter(rand, 3), 46 + jitter(rand, 3))
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function confetti(ctx: CanvasRenderingContext2D, L: StripLayout, rand: Rand, count: number) {
  const colours = ['#d9534f', '#e9b949', '#4a7fa5', '#3f9e4d', '#f2a7b5']
  ctx.save()
  for (const p of decorPoints(L, rand, count, 8)) {
    if (p.y < 52) continue // leave the bunting alone
    ctx.fillStyle = colours[Math.floor(rand() * colours.length)]
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(rand() * Math.PI)
    if (rand() < 0.5) ctx.fillRect(-7, -3, 14, 6)
    else {
      ctx.beginPath()
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}

export const FRAMES: FrameDesign[] = [
  {
    id: 'plain',
    name: 'Plain paper',
    paper: '#fbf7ec',
    ink: '#23201c',
    stamp: '#d2633a',
    slotEmpty: '#efe6d2',
    photoBorder: true,
    stripBorder: true,
  },
  {
    id: 'love-notes',
    name: 'Love notes',
    paper: '#f7ddd7',
    ink: '#5a2a2a',
    stamp: '#b33a3a',
    slotEmpty: '#efcdc6',
    photoBorder: true,
    stripBorder: true,
    drawFront: (ctx, rand, L) => scatter(ctx, L, rand, ['heart', 'heart', 'letter'], 26, [26, 40], '#5a2a2a'),
  },
  {
    id: 'night-sky',
    name: 'Night sky',
    paper: '#25304a',
    ink: '#f6f0e1',
    stamp: '#e9b949',
    slotEmpty: '#34415e',
    photoBorder: true,
    stripBorder: false,
    drawFront: (ctx, rand, L) => {
      scatter(ctx, L, rand, ['star', 'sparkle', 'sparkle'], 34, [18, 34], '#f6f0e1')
      if (L.showText) drawDoodle(ctx, doodle('moon'), 92, L.footerTop + 150, 90, -12, '#f6f0e1')
    },
  },
  {
    id: 'film',
    name: 'Film strip',
    paper: '#1f1c1a',
    ink: '#f6f0e1',
    stamp: '#e58a4e',
    slotEmpty: '#2e2a27',
    photoBorder: false,
    stripBorder: false,
    drawBehind: (ctx, _rand, L) => sprocketHoles(ctx, L, '#f6f0e1'),
  },
  {
    id: 'air-mail',
    name: 'Air mail',
    paper: '#fffdf6',
    ink: '#23201c',
    stamp: '#2f5f8a',
    slotEmpty: '#efe9dc',
    photoBorder: true,
    stripBorder: false,
    drawBehind: (ctx, _rand, L) => airmailBorder(ctx, L),
    drawFront: (ctx, rand, L) => {
      if (!L.showText) return // postmark + plane live in the caption footer
      postmark(ctx, rand, 140, L.footerTop + 150, '#2f5f8a')
      drawDoodle(ctx, doodle('plane'), L.width - 120, L.footerTop + 140, 110, -10, '#23201c')
    },
  },
  {
    id: 'party',
    name: 'Party',
    paper: '#fbf3df',
    ink: '#23201c',
    stamp: '#d2633a',
    slotEmpty: '#efe4c8',
    photoBorder: true,
    stripBorder: true,
    drawBehind: (ctx, rand, L) => confetti(ctx, L, rand, 90),
    drawFront: (ctx, rand, L) => bunting(ctx, L, rand, '#23201c'),
  },
]

export const DEFAULT_FRAME_ID = FRAMES[0].id

export const frameById = (id: string): FrameDesign => FRAMES.find((f) => f.id === id) ?? FRAMES[0]

/** Stable seed per frame design so decorations are identical on both sides. */
export function frameRand(frame: FrameDesign, salt = 0): Rand {
  let h = 2166136261 ^ salt
  for (const ch of frame.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return seeded(h)
}
