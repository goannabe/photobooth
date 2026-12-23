// Cartoon eyes: a WebGL lens over each eye. The shader looks up, for every
// output pixel, which input pixel lands there. `lensSource` is the same curve
// in TypeScript, so the ink lashes can follow the enlarged lids exactly.

import type { Point } from './tracker'

export interface Lens extends Point {
  radius: number
  strength: number // 0 = untouched, towards 1 = enormous
}

const VERTEX = `
attribute vec2 a;
varying vec2 uv;
void main() {
  uv = vec2(a.x + 1.0, 1.0 - a.y) * 0.5;
  gl_Position = vec4(a, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D picture;
uniform vec2 size;
uniform vec4 lens[2]; // x, y, radius, strength

vec2 through(vec2 p, vec4 l) {
  vec2 d = p - l.xy;
  float r = length(d) / max(l.z, 1.0);
  if (r >= 1.0) return p;
  float k = 1.0 - r * r;
  return l.xy + d * (1.0 - l.w * k * k);
}

void main() {
  vec2 p = through(through(uv * size, lens[0]), lens[1]);
  gl_FragColor = vec4(texture2D(picture, p / size).rgb, 1.0);
}`

/** Distance from the lens centre (0–1 of its radius) that is shown at distance r. */
export const lensSource = (r: number, strength: number) => (r >= 1 ? r : r * (1 - strength * (1 - r * r) ** 2))

/** Where a point of the original picture ends up once it is seen through the lens. */
export function throughLens(p: Point, lens: Lens): Point {
  const dx = p.x - lens.x
  const dy = p.y - lens.y
  const from = Math.hypot(dx, dy) / lens.radius
  if (from >= 1 || from === 0) return p
  // lensSource only ever increases with r (for strength < 1), so bisect.
  let lo = 0
  let hi = 1
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2
    if (lensSource(mid, lens.strength) < from) lo = mid
    else hi = mid
  }
  const k = hi / from
  return { x: lens.x + dx * k, y: lens.y + dy * k }
}

export interface EyeWarp {
  /** Returns a canvas holding the warped picture, or null if the GPU gave up. */
  draw: (source: HTMLCanvasElement, w: number, h: number, lenses: Lens[]) => HTMLCanvasElement | null
  close: () => void
}

export function createEyeWarp(): EyeWarp {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false })
  if (!gl) throw new Error('WebGL is not available')

  const program = gl.createProgram()
  for (const [type, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Eye shader failed: ${gl.getProgramInfoLog(program)}`)
  }
  gl.useProgram(program)

  // one triangle that covers the whole picture
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(program, 'a')
  gl.enableVertexAttribArray(a)
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  const sizeAt = gl.getUniformLocation(program, 'size')
  const lensAt = gl.getUniformLocation(program, 'lens')

  return {
    draw: (source, w, h, lenses) => {
      if (gl.isContextLost()) return null
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.uniform2f(sizeAt, w, h)
      gl.uniform4fv(lensAt, [0, 1].flatMap((i) => (lenses[i] ? [lenses[i].x, lenses[i].y, lenses[i].radius, lenses[i].strength] : [0, 0, 1, 0])))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return canvas
    },
    close: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
