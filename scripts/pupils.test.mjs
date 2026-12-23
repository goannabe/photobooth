// Unit tests for the googly-eye pupils. Usage: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BLINK, clampReach, isShut, PUPIL, restingPupil, stepPupil } from '../src/booth/face/pupils.ts'

const STILL = { x: 0, y: 0 }
const far = (p) => Math.hypot(p.x, p.y)

test('the pupil always fits inside the white', () => {
  assert.ok(PUPIL.SIZE + PUPIL.REACH < 1)
  assert.ok(Math.abs(far(clampReach({ x: 30, y: -40 })) - PUPIL.REACH) < 1e-9)
  assert.deepEqual(clampReach({ x: 0.1, y: -0.2 }), { x: 0.1, y: -0.2 })
})

test('violent shaking never pushes a pupil past the rim', () => {
  for (const eye of [0, 1]) {
    const p = restingPupil()
    for (let i = 0; i < 2000; i++) {
      stepPupil(p, { x: Math.sin(i) * 9, y: 5 }, { x: Math.sin(i * 0.7) * 4, y: Math.cos(i * 1.3) * 4 }, eye, false)
      assert.ok(far(p) <= PUPIL.REACH + 1e-9)
    }
  }
})

const glance = (eye, calm) => {
  const p = restingPupil()
  const xs = []
  for (let i = 0; i < 240; i++) {
    stepPupil(p, { x: 0.2, y: 0 }, STILL, eye, calm)
    xs.push(p.x)
  }
  return xs
}

test('a glance lags, overshoots, then settles on the target', () => {
  for (const eye of [0, 1]) {
    const xs = glance(eye, false)
    assert.ok(xs[2] < 0.1)
    assert.ok(Math.max(...xs) > 0.2 * 1.1)
    assert.ok(Math.abs(xs.at(-1) - 0.2) < 1e-3)
  }
})

test('reduced motion follows without overshooting', () => {
  for (const eye of [0, 1]) {
    const xs = glance(eye, true)
    assert.ok(Math.max(...xs) <= 0.2 + 1e-9)
    assert.ok(Math.abs(xs.at(-1) - 0.2) < 1e-3)
  }
})

test('the two pupils wobble out of step', () => {
  const [a, b] = [glance(0, false), glance(1, false)]
  assert.ok(Math.max(...a.map((x, i) => Math.abs(x - b[i]))) > 0.02)
})

test('a quick head movement throws the pupils the other way; tiny jitter does nothing', () => {
  const p = restingPupil()
  for (let i = 0; i < 6; i++) stepPupil(p, STILL, { x: 0.25, y: 0 }, 0, false)
  assert.ok(p.x < -0.1)
  const q = restingPupil()
  for (let i = 0; i < 60; i++) stepPupil(q, STILL, { x: PUPIL.RATTLE_FROM * (i % 2 ? 1 : -1), y: 0 }, 0, false)
  assert.equal(far(q), 0)
})

test('blink has hysteresis', () => {
  const between = (BLINK.SHUT_ABOVE + BLINK.OPEN_BELOW) / 2
  assert.equal(isShut(false, between), false)
  assert.equal(isShut(true, between), true)
  assert.equal(isShut(false, 0.9), true)
  assert.equal(isShut(true, 0.1), false)
})
