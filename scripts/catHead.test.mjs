// Unit tests for the cat's head: does it hide the person, and does it behave? Usage: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { headOutline, latch, MEOW, meowAt, meowSpot, poseHead, steady, toHead } from '../src/booth/face/catHead.ts'

// A person in 3D, in centimetres, y up and z towards the camera. Landmarks are
// close to MediaPipe's standard face; the skull is an ellipsoid with hair on it.
const LANDMARKS = { top: [0, 8.3, 4.5], chin: [0, -9.4, 4.3], sideL: [-7.7, 0.7, -2.4], sideR: [7.7, 0.7, -2.4], nose: [0, -0.5, 7.6], lip: [0, -3.4, 6] }
const SKULL = { at: [0, 2.6, -1.8], r: [9.3, 12.4, 10.8] } // hair stands about 6 cm above the hairline

function camera({ yaw = 0, pitch = 0, roll = 0, scale = 12, x = 480, y = 360 }) {
  return ([a, b, c]) => {
    const [x1, z1] = [a * Math.cos(yaw) + c * Math.sin(yaw), c * Math.cos(yaw) - a * Math.sin(yaw)]
    const [y2] = [b * Math.cos(pitch) - z1 * Math.sin(pitch)]
    const [px, py] = [x1 * scale, -y2 * scale]
    return { x: x + px * Math.cos(roll) - py * Math.sin(roll), y: y + px * Math.sin(roll) + py * Math.cos(roll) }
  }
}
const poseFor = (view) => {
  const see = camera(view)
  return poseHead(Object.fromEntries(Object.entries(LANDMARKS).map(([k, p]) => [k, see(p)])), view.roll ?? 0)
}
const inside = (p, shape) => {
  let odd = false
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [a, b] = [shape[i], shape[j]]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

test('the cat head covers the whole human head at everyday angles and distances', () => {
  for (const yaw of [-0.6, -0.3, 0, 0.3, 0.6]) {
    for (const pitch of [-0.35, 0, 0.35]) {
      for (const [roll, scale] of [[0, 12], [0.4, 5], [-0.4, 20]]) {
        const view = { yaw, pitch, roll, scale }
        const see = camera(view)
        const pose = poseFor(view)
        const shape = headOutline(pose)
        for (let i = 0; i < 40; i++) {
          for (let j = 0; j <= 20; j++) {
            const [a, b] = [(i / 40) * Math.PI * 2, (j / 20) * Math.PI]
            const p = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)].map((v, k) => SKULL.at[k] + v * SKULL.r[k])
            const q = toHead(see(p), pose.at, pose.unit, pose.tilt)
            assert.ok(inside(q, shape), `hair shows at ${JSON.stringify(view)}: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`)
          }
        }
        assert.ok(inside(toHead(see(LANDMARKS.chin), pose.at, pose.unit, pose.tilt), shape))
      }
    }
  }
})

test('turning, nodding and coming closer read as such', () => {
  assert.ok(Math.abs(poseFor({}).yaw) < 0.01 && Math.abs(poseFor({}).pitch) < 0.05)
  assert.ok(poseFor({ yaw: 0.4 }).yaw > 0.4 && poseFor({ yaw: -0.4 }).yaw < -0.4)
  assert.ok(poseFor({ pitch: 0.3 }).pitch > 0.2 && poseFor({ pitch: -0.3 }).pitch < -0.2)
  assert.ok(Math.abs(poseFor({ scale: 24 }).unit / poseFor({ scale: 12 }).unit - 2) < 1e-9)
})

test('opening the mouth lengthens the jaw but does not swell the head', () => {
  const see = camera({})
  const points = Object.fromEntries(Object.entries(LANDMARKS).map(([k, p]) => [k, see(p)]))
  const shut = poseHead(points, 0)
  const open = poseHead({ ...points, chin: see([0, -13, 3.5]) }, 0)
  assert.equal(open.unit, shut.unit)
  assert.equal(open.half, shut.half)
  assert.ok(open.down > shut.down)
})

test('latch and steady ignore wavering', () => {
  assert.equal(latch(false, 0.4, 0.5, 0.3), false)
  assert.equal(latch(true, 0.4, 0.5, 0.3), true)
  let v = 0.3
  for (let i = 0; i < 50; i++) v = steady(v, 0.3 + (i % 2 ? 0.015 : -0.015))
  assert.equal(v, 0.3)
  assert.ok(Math.abs(steady(0, 0.8) - 0.78) < 1e-9)
})

test('meow pops in, stays about a second, and is gone before the next may come', () => {
  assert.ok(meowAt(0.02, false).x > meowAt(0.02, false).y)
  assert.deepEqual(meowAt(0.8, false), { alpha: 1, x: 1, y: 1 })
  assert.deepEqual(meowAt(0.02, true), { alpha: 1, x: 1, y: 1 })
  assert.equal(meowAt(MEOW.COOLDOWN, false), null)
})

test('the bubble never covers the head or leaves the printed picture', () => {
  let placed = 0
  for (const x of [200, 480, 700]) {
    for (const scale of [6, 12, 22]) {
      for (const roll of [-0.4, 0, 0.4]) {
        const pose = poseFor({ x, scale, roll })
        const spot = meowSpot(pose, 120, 840, 0, 0.62, 1)
        if (!spot) continue
        placed++
        const half = (0.62 * pose.unit * spot.size) / 2
        assert.ok(spot.x - half >= 119 && spot.x + half <= 841)
        for (const p of headOutline(pose)) {
          const px = pose.at.x + (p.x * Math.cos(roll) - p.y * Math.sin(roll)) * pose.unit
          assert.ok(Math.abs(px - spot.x) > half)
        }
      }
    }
  }
  assert.ok(placed > 12)
})
