// Canvas strip compositing + PNG export (SPEC §7). The export always comes
// from here, so both people's downloads are built from identical inputs.

import { doodleById, drawDoodle } from './doodles'
import { frameById, frameRects, frameRand, type Rect, type StripLayout, stripLayout } from './frames'
import type { ColourMode, FrameShots, ShootMode, Sticker } from './messages'
import { hatch, seeded, sketchRect } from './sketch'

export interface StripInput {
  frameId: string
  colourMode: ColourMode
  mode: ShootMode
  shots: FrameShots[]
  caption: string
  stamp: string
  stickers: Sticker[]
  showText: boolean
  includeStickers?: boolean
}

/** Frame count comes from the shots array; together mode widens the strip. */
export const layoutFor = (input: Pick<StripInput, 'shots' | 'mode' | 'showText'>): StripLayout =>
  stripLayout(input.shots.length, input.mode, input.showText)

export const STICKER_BASE_SIZE = 130 // px at scale 1, in strip coordinates

let fontsReady: Promise<unknown> | null = null
export function ensureFonts(): Promise<unknown> {
  fontsReady ??= Promise.all([
    document.fonts.load('52px "Special Elite"'),
    document.fonts.load('80px "Patrick Hand"'),
  ]).catch(() => undefined)
  return fontsReady
}

const imageCache = new Map<string, Promise<HTMLImageElement>>()
function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imageCache.get(src)
  if (!p) {
    if (imageCache.size > 40) imageCache.clear()
    p = new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('image failed to load'))
      img.src = src
    })
    imageCache.set(src, p)
  }
  return p
}

/** Draw `img` into `r`, cropping to cover. Optionally converted to grayscale. */
function drawPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement, r: Rect, bw: boolean) {
  const scale = Math.max(r.w / img.width, r.h / img.height)
  const sw = r.w / scale
  const sh = r.h / scale
  const sx = (img.width - sw) / 2
  const sy = (img.height - sh) / 2
  if (!bw) {
    ctx.drawImage(img, sx, sy, sw, sh, r.x, r.y, r.w, r.h)
    return
  }
  // Manual grayscale rather than ctx.filter: same result in every browser.
  const tmp = document.createElement('canvas')
  tmp.width = Math.round(r.w)
  tmp.height = Math.round(r.h)
  const t = tmp.getContext('2d')!
  t.drawImage(img, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height)
  const data = t.getImageData(0, 0, tmp.width, tmp.height)
  const px = data.data
  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
    const v = Math.max(0, Math.min(255, (lum - 128) * 1.12 + 128)) // a touch of contrast, like old film
    px[i] = px[i + 1] = px[i + 2] = v
  }
  t.putImageData(data, 0, 0)
  ctx.drawImage(tmp, r.x, r.y)
}

function drawEmptySlot(ctx: CanvasRenderingContext2D, r: Rect, n: number, fill: string, ink: string, rand: () => number) {
  ctx.save()
  ctx.fillStyle = fill
  ctx.fillRect(r.x, r.y, r.w, r.h)
  ctx.globalAlpha = 0.25
  hatch(ctx, r.x, r.y, r.w, r.h, rand, ink, 22)
  ctx.globalAlpha = 0.45
  ctx.fillStyle = ink
  ctx.font = '150px "Patrick Hand"'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(n), r.x + r.w / 2, r.y + r.h / 2)
  ctx.restore()
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, start: number, maxWidth: number) {
  let size = start
  do {
    ctx.font = `${size}px ${family}`
    if (ctx.measureText(text).width <= maxWidth) break
    size -= 2
  } while (size > 20)
  return size
}

export async function composeStrip(input: StripInput, target?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  await ensureFonts()
  const frame = frameById(input.frameId)
  const bw = input.colourMode === 'bw'

  // Load every image before touching the canvas so a preview never flashes half-drawn.
  const loaded = await Promise.all(
    input.shots.map(async (s) => ({
      host: s.host ? await loadImage(s.host).catch(() => null) : null,
      guest: s.guest ? await loadImage(s.guest).catch(() => null) : null,
    })),
  )

  const L = layoutFor(input)
  const canvas = target ?? document.createElement('canvas')
  canvas.width = L.width
  canvas.height = L.height
  const ctx = canvas.getContext('2d')!
  // Separate seeded streams per layer, so decorations never shift as slots fill in.
  const rand = frameRand(frame, 3)

  // 1. paper
  ctx.fillStyle = frame.paper
  ctx.fillRect(0, 0, L.width, L.height)

  // 2. decoration that sits behind photos
  frame.drawBehind?.(ctx, frameRand(frame, 1), L)

  // 3. photos
  for (let i = 0; i < L.frames; i++) {
    const imgs = loaded[i]
    // Together: host on the left, guest on the right, each a full-size photo.
    // Turns: one photo per frame, from whoever posed.
    const sources = L.photosPerFrame === 2 ? [imgs.host, imgs.guest] : [imgs.host ?? imgs.guest]
    frameRects(L, i).forEach((r, c) => {
      const img = sources[c]
      if (img) drawPhoto(ctx, img, r, bw)
      else drawEmptySlot(ctx, r, i + 1, frame.slotEmpty, frame.ink, seeded(i * 2 + c + 11))
      if (frame.photoBorder) sketchRect(ctx, r.x, r.y, r.w, r.h, rand, { color: frame.ink, width: 3.2, wobble: 1.6 })
    })
  }

  // 4. decoration on top
  frame.drawFront?.(ctx, frameRand(frame, 2), L)

  // 5. caption + date stamp (typewriter)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const caption = input.caption.trim()
  const captionY = L.footerTop + 128
  if (L.showText && caption) {
    ctx.fillStyle = frame.ink
    fitFont(ctx, caption, '"Special Elite"', 54, L.width - 300)
    ctx.fillText(caption, L.width / 2, captionY)
  }
  if (L.showText && input.stamp) {
    ctx.fillStyle = frame.stamp
    ctx.font = '34px "Special Elite"'
    ctx.letterSpacing = '4px'
    ctx.fillText(input.stamp, L.width / 2, caption ? captionY + 72 : captionY + 20)
  }
  ctx.restore()

  // 6. stickers
  if (input.includeStickers !== false) {
    for (const s of input.stickers) {
      const d = doodleById(s.kind)
      if (d) drawDoodle(ctx, d, s.x * L.width, s.y * L.height, STICKER_BASE_SIZE * s.scale, s.rotation)
    }
  }

  // 7. sketch border round the whole strip
  if (frame.stripBorder) {
    sketchRect(ctx, 14, 14, L.width - 28, L.height - 28, frameRand(frame, 4), { color: frame.ink, width: 3, wobble: 2.5 })
  }

  return canvas
}

export function stripFilename(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `photobooth-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.png`
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not export the strip'))), 'image/png'),
  )
}

export async function downloadStrip(canvas: HTMLCanvasElement) {
  const blob = await canvasToBlob(canvas)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = stripFilename()
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Date stamp in the style of an old film camera, e.g. "21 DEC 2026". Host's clock decides. */
export function makeStamp(at = new Date()): string {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  return `${at.getDate()} ${months[at.getMonth()]} ${at.getFullYear()}`
}
