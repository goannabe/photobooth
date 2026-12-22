// Canvas-backed MediaStreams: the solo-demo doodle partner, and the stand-in
// feed sent to your partner when your camera is off (blank doodle or your
// uploaded photo). Keeps every code path dealing in real MediaStreams.

export interface DrawnStream {
  stream: MediaStream
  canvas: HTMLCanvasElement
  stop: () => void
}

export function createDrawnStream(
  draw: (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void,
  w = 640,
  h = 480,
  fps = 15,
): DrawnStream {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const start = performance.now()
  const tick = () => draw(ctx, (performance.now() - start) / 1000, w, h)
  tick()
  // setInterval rather than rAF so frames keep flowing when the tab is hidden.
  const timer = window.setInterval(tick, 1000 / fps)
  const stream = canvas.captureStream(fps)
  return {
    stream,
    canvas,
    stop: () => {
      window.clearInterval(timer)
      stream.getTracks().forEach((t) => t.stop())
    },
  }
}

const PAPER = '#f6f0e1'
const INK = '#23201c'

function paper(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(74,127,165,0.18)'
  ctx.lineWidth = 2
  for (let y = 40; y < h; y += 34) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
}

export type DoodlePose = 'idle' | 'grin' | 'wink' | 'surprised' | 'kiss'
export const DOODLE_POSES: DoodlePose[] = ['grin', 'wink', 'surprised', 'kiss']

/** A doodle person (original character), used for the sample stills in strip previews. */
export function drawDoodlePerson(ctx: CanvasRenderingContext2D, t: number, w: number, h: number, pose: DoodlePose = 'idle') {
  paper(ctx, w, h)
  const bob = pose === 'idle' ? Math.sin(t * 2.2) * 8 : 0
  const cx = w / 2
  const cy = h * 0.5 + bob
  const r = h * 0.27
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = 5

  // shoulders / jumper
  ctx.fillStyle = '#b33a3a'
  ctx.beginPath()
  ctx.moveTo(cx - r * 1.5, h + 10)
  ctx.quadraticCurveTo(cx - r * 1.4, cy + r * 0.95, cx, cy + r * 0.95)
  ctx.quadraticCurveTo(cx + r * 1.4, cy + r * 0.95, cx + r * 1.5, h + 10)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // head
  ctx.fillStyle = '#f3d9b8'
  ctx.beginPath()
  ctx.ellipse(cx, cy, r * 0.9, r, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  // scribbly hair
  ctx.lineWidth = 4
  ctx.beginPath()
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * (1.05 + (i / 14) * 0.9)
    const rr = r * (1.02 + (i % 2) * 0.14)
    const x = cx + Math.cos(a) * rr * 0.92
    const y = cy - r * 0.08 + Math.sin(a) * rr
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  // eyes
  const blink = pose === 'idle' && t % 3.4 < 0.15
  const eyeY = cy - r * 0.12
  ctx.fillStyle = INK
  for (const side of [-1, 1]) {
    const ex = cx + side * r * 0.34
    if (blink || (pose === 'wink' && side === 1) || pose === 'kiss') {
      ctx.beginPath()
      ctx.moveTo(ex - 12, eyeY)
      ctx.quadraticCurveTo(ex, eyeY + 8, ex + 12, eyeY)
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.arc(ex, eyeY, pose === 'surprised' ? 10 : 7, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // cheeks
  ctx.fillStyle = 'rgba(217,83,79,0.35)'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(cx + side * r * 0.55, cy + r * 0.2, 16, 10, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // mouth
  const my = cy + r * 0.38
  ctx.lineWidth = 5
  ctx.beginPath()
  if (pose === 'surprised') {
    ctx.ellipse(cx, my + 4, 14, 18, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else if (pose === 'kiss') {
    ctx.fillStyle = '#d9534f'
    ctx.ellipse(cx, my, 10, 8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    // a little heart floating off
    ctx.save()
    ctx.translate(cx + r * 0.95, cy - r * 0.2)
    ctx.scale(0.5, 0.5)
    ctx.beginPath()
    ctx.moveTo(0, 30)
    ctx.bezierCurveTo(-40, 0, -20, -30, 0, -8)
    ctx.bezierCurveTo(20, -30, 40, 0, 0, 30)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  } else {
    const wide = pose === 'grin' ? 1.4 : 1
    ctx.moveTo(cx - 26 * wide, my - 4)
    ctx.quadraticCurveTo(cx, my + 22 * wide, cx + 26 * wide, my - 4)
    ctx.stroke()
  }

  // waving hand while idle
  if (pose === 'idle') {
    const wave = Math.sin(t * 6) * 0.35
    ctx.save()
    ctx.translate(cx + r * 1.35, cy + r * 0.55)
    ctx.rotate(-0.4 + wave)
    ctx.fillStyle = '#f3d9b8'
    ctx.beginPath()
    ctx.ellipse(0, -40, 22, 28, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  // name tag
  ctx.fillStyle = INK
  ctx.font = '28px "Patrick Hand", cursive'
  ctx.textAlign = 'left'
  ctx.fillText('your doodle date', 18, 38)
}

/** Stand-in feed when the camera is off: your uploaded photo, or a doodle note. */
export function drawCameraOff(ctx: CanvasRenderingContext2D, w: number, h: number, photo: HTMLImageElement | null, mirror: boolean) {
  if (photo) {
    const scale = Math.max(w / photo.width, h / photo.height)
    const dw = photo.width * scale
    const dh = photo.height * scale
    ctx.save()
    if (mirror) {
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(photo, (w - dw) / 2, (h - dh) / 2, dw, dh)
    ctx.restore()
    return
  }
  paper(ctx, w, h)
  ctx.strokeStyle = INK
  ctx.lineWidth = 5
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  // a little sketched camera, crossed out
  const cx = w / 2
  const cy = h / 2 - 20
  ctx.beginPath()
  ctx.roundRect(cx - 90, cy - 55, 180, 120, 18)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy + 5, 36, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx - 40, cy - 55)
  ctx.lineTo(cx - 25, cy - 75)
  ctx.lineTo(cx + 25, cy - 75)
  ctx.lineTo(cx + 40, cy - 55)
  ctx.stroke()
  ctx.strokeStyle = '#b33a3a'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(cx - 120, cy + 90)
  ctx.lineTo(cx + 120, cy - 90)
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.font = '34px "Patrick Hand", cursive'
  ctx.textAlign = 'center'
  ctx.fillText('camera off', cx, cy + 130)
}
