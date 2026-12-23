// Dress-up test: a synthetic, animated face is fed to Chrome as the camera.
// Usage: npm run dev (another terminal), then: npm run e2e:dressup [url] [screenshot-dir]
// Runs its parts at the same time. The two-person part needs internet.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const URL_BASE = process.argv[2] ?? 'http://localhost:5173/'
const OUT = process.argv[3] ?? 'e2e-shots/dressup'
fs.mkdirSync(OUT, { recursive: true })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dressup-'))
const executablePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
const check = (ok, what) => {
  console.log(ok ? 'PASS' : 'FAIL', what)
  if (!ok) failures++
}

/** Draws a softly shaded face that tilts, smiles and raises its brows, as a motion-JPEG file. */
async function makeFaceVideo() {
  const b = await puppeteer.launch({ executablePath, headless: true })
  const page = await b.newPage()
  const frames = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 640
    c.height = 480
    const x = c.getContext('2d')
    const soft = (cx, cy, rx, ry, colour, blur) => {
      x.save()
      x.filter = `blur(${blur}px)`
      x.fillStyle = colour
      x.beginPath()
      x.ellipse(cx, cy, rx, ry, 0, 0, 7)
      x.fill()
      x.restore()
    }
    const stroke = (d, colour, width, blur = 1) => {
      x.save()
      x.filter = `blur(${blur}px)`
      x.strokeStyle = colour
      x.lineWidth = width
      x.lineCap = 'round'
      x.stroke(new Path2D(d))
      x.restore()
    }
    const out = []
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2
      const smile = (1 - Math.cos(a)) / 2
      const brow = Math.max(0, Math.sin(a)) * 9
      x.fillStyle = '#8fa3ad'
      x.fillRect(0, 0, 640, 480)
      x.save()
      x.translate(320 + Math.sin(a) * 25, 270)
      x.rotate(Math.sin(a) * 0.14)
      soft(0, 230, 190, 90, '#34495e', 2)
      soft(0, 130, 48, 70, '#c08a68', 3)
      soft(0, -35, 122, 145, '#3b2a20', 3)
      soft(0, 0, 100, 135, '#dba583', 2)
      soft(0, -60, 70, 45, '#e8b998', 16)
      soft(-62, 45, 26, 50, '#c98f6e', 14)
      soft(62, 45, 26, 50, '#c98f6e', 14)
      for (const s of [-1, 1]) {
        soft(s * 40, -18, 27, 17, '#c08a68', 6)
        soft(s * 40, -15, 19, 9, '#f7f3ee', 1)
        soft(s * 40, -15, 8, 8.5, '#4a3020', 1)
        soft(s * 40, -15, 4, 4, '#0c0808', 0.5)
        stroke(`M${s * 40 - 20} -14 Q${s * 40} -31 ${s * 40 + 20} -14`, '#3a2418', 3)
        stroke(`M${s * 18} ${-42 - brow} Q${s * 42} ${-54 - brow} ${s * 64} ${-40 - brow}`, '#3b2a20', 8, 1.5)
      }
      stroke('M-8 -12 Q-13 22 -17 34', '#c08a68', 5, 3)
      soft(0, 30, 13, 11, '#e6b494', 5)
      soft(-9, 41, 5, 3, '#7a4a38', 1.5)
      soft(9, 41, 5, 3, '#7a4a38', 1.5)
      const w = 27 + smile * 16
      const up = smile * 11
      x.save()
      x.filter = 'blur(1px)'
      x.fillStyle = '#b5524e'
      x.fill(new Path2D(`M${-w} ${76 - up} Q-10 66 0 70 Q10 66 ${w} ${76 - up} Q0 ${92 + smile * 14} ${-w} ${76 - up} Z`))
      x.fillStyle = '#fbf5ee'
      if (smile > 0.3) x.fill(new Path2D(`M${-w * 0.75} ${77 - up * 0.6} Q0 75 ${w * 0.75} ${77 - up * 0.6} Q0 ${84 + smile * 8} ${-w * 0.75} ${77 - up * 0.6} Z`))
      x.restore()
      x.restore()
      out.push(c.toDataURL('image/jpeg', 0.92).split(',')[1])
    }
    return out
  })
  await b.close()
  const file = path.join(tmp, 'face.mjpeg')
  fs.writeFileSync(file, Buffer.concat(frames.map((f) => Buffer.from(f, 'base64'))))
  return file
}

const launch = (face) =>
  puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(face ? [`--use-file-for-fake-video-capture=${face}`] : [])],
  })

async function open(browser, name, { viewport = { width: 1280, height: 800 }, query = '', reduced = false, before } = {}) {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.setViewport(viewport)
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  const requests = []
  page.on('request', (r) => requests.push(r.url()))
  page.on('pageerror', (e) => check(false, `${name}: page error ${e.message}`))
  page.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log(`  [${name}]`, m.text().slice(0, 220)))
  await before?.(page)
  await page.goto(URL_BASE + query)
  await page.click('button[aria-label="enter the booth"]')
  return { page, requests }
}
const clickText = async (page, text) => (await page.waitForSelector(`::-p-text(${text})`, { timeout: 15000 })).click()
const item = (n) => `.dress-item:nth-of-type(${n})` // 1 eyes, 2 cat, 3 hearts, 4 crown
const note = (page, text, timeout = 30000) =>
  page.waitForFunction((t) => document.querySelector('.dress-note')?.textContent.includes(t), { timeout, polling: 100 }, text).then(() => true, () => false)
const pressed = (page) => page.$$eval('.dress-item', (els) => els.map((e) => (e.getAttribute('aria-pressed') === 'true' ? 1 : 0)).join(''))
const grab = (page, selector, file) =>
  page.$eval(selector, (v) => {
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    return c.toDataURL('image/png')
  }).then((d) => fs.writeFileSync(`${OUT}/${file}.png`, Buffer.from(d.split(',')[1], 'base64')))
/** Share of pixels close to the crown's gold. */
const goldIn = (page, selector) =>
  page.$eval(selector, (el) => {
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 120
    const x = c.getContext('2d')
    x.drawImage(el, 0, 0, 160, 120)
    const d = x.getImageData(0, 0, 160, 120).data
    let n = 0
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 233) < 28 && Math.abs(d[i + 1] - 185) < 28 && Math.abs(d[i + 2] - 73) < 45) n++
    return n / 19200
  })
const MINE = 'video[aria-label="your camera"]'
const THEIRS = 'video[aria-label="your person’s camera"]'
/** Px by which the setup screen scrolls sideways or down, or its parts run into each other. */
const overflow = (page) =>
  page.$eval('.screen', (el) => {
    const box = (s) => document.querySelector(s).getBoundingClientRect()
    return Math.max(
      el.scrollHeight - el.clientHeight,
      el.scrollWidth - el.clientWidth,
      box('.status').bottom - box('.setup-windows').top,
      box('.machine').bottom - window.innerHeight,
    )
  })

async function solo(browser) {
  const { page, requests } = await open(browser, 'solo')
  await clickText(page, 'go solo')
  await page.waitForSelector(`${item(1)}:not([disabled])`)
  check(!requests.some((u) => /face_landmarker|vision_wasm/.test(u)), 'nothing extra is downloaded before dressing up')
  check((await goldIn(page, MINE)) < 0.002, 'plain camera has no crown')
  for (const [n, name] of [[1, 'eyes'], [2, 'eyes-cat'], [3, 'eyes-hearts']]) {
    await page.click(item(n))
    if (n === 1) check(await note(page, 'raise your eyebrows'), 'big eyes come on')
    for (let i = 0; i < 3; i++) {
      await sleep(700)
      await grab(page, MINE, `${name}-${i}`)
    }
  }
  check((await pressed(page)) === '1010', 'one accessory at a time, alongside big eyes')
  await page.click(item(1))
  // drag the crown onto the window
  const from = await (await page.$(item(4))).boundingBox()
  const to = await (await page.$('[data-dress-target]')).boundingBox()
  await page.mouse.move(from.x + 20, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
  check(!!(await page.$('.dress-ghost')), 'the item follows the pointer while dragging')
  await page.mouse.up()
  check((await pressed(page)) === '0001', 'dropping the crown on your window puts it on')
  await sleep(600)
  await grab(page, MINE, 'crown')
  check((await goldIn(page, MINE)) > 0.01, 'crown is drawn on the face')
  await page.screenshot({ path: `${OUT}/desktop-setup.png` })
  check((await overflow(page)) <= 2, 'desktop setup does not scroll')
  // keyboard: off, then on again
  await page.focus(item(4))
  await page.keyboard.press('Enter')
  check((await pressed(page)) === '0000', 'keyboard takes it off')
  await sleep(400)
  check((await goldIn(page, MINE)) < 0.002, 'taking it off returns to the plain camera')
  await page.keyboard.press('Enter')
  check(await note(page, 'tap again to take off'), 'and puts it back on')
  await page.click('.machine-btn')
  const photo = await page.waitForSelector('.admire img', { timeout: 20000 })
  check((await goldIn(page, '.admire img')) > 0.01, 'the crown is in the printed photo')
  await photo.dispose()
  const own = new URL(URL_BASE).host
  const foreign = [...new Set(requests.filter((u) => /^(http|ws)/.test(u) && new URL(u).host !== own))]
  check(!foreign.length, `solo dress-up contacts no other site ${foreign.join(' ')}`)
}

async function phone(browser) {
  const viewport = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  const { page } = await open(browser, 'phone', { viewport, reduced: true })
  await clickText(page, 'go solo')
  await page.waitForSelector(`${item(3)}:not([disabled])`)
  await page.tap(item(3))
  check(await note(page, 'try a smile'), 'phone: tap puts hearts on (reduced motion)')
  await page.tap(item(1))
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/phone-setup.png` })
  await grab(page, MINE, 'phone-reduced-motion')
  check((await overflow(page)) <= 2, 'phone setup does not scroll')
}

async function denied(browser) {
  const { page } = await open(browser, 'denied', {
    before: (p) => p.evaluateOnNewDocument(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
    }),
  })
  await clickText(page, 'go solo')
  check(await note(page, 'needs your camera'), 'camera denied: the rail says why')
  check((await page.$$('.dress-item:disabled')).length === 4, 'camera denied: items are switched off')
}

async function broken(browser) {
  const { page } = await open(browser, 'broken', {
    before: async (p) => {
      await p.setRequestInterception(true)
      p.on('request', (r) => (r.url().includes('face_landmarker.task') ? r.abort() : r.continue()))
    },
  })
  await clickText(page, 'go solo')
  await (await page.waitForSelector(`${item(4)}:not([disabled])`)).click()
  check(await note(page, 'back to plain'), 'model missing: falls back to the plain camera and says so')
  check((await pressed(page)) === '0000' && (await page.$eval(MINE, (v) => v.videoWidth > 0)), 'model missing: camera still works')
}

async function pair(browser) {
  const viewport = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  const { page: host } = await open(browser, 'host', { viewport })
  await clickText(host, 'create a room')
  const code = (await (await host.waitForSelector('.badge-code', { timeout: 20000 })).evaluate((e) => e.textContent)).replace('-', '')
  await (await host.waitForSelector(`${item(4)}:not([disabled])`)).click()
  check(await note(host, 'tap again to take off'), 'host dresses up while waiting')
  const { page: guest } = await open(browser, 'guest', { query: `?room=${code}` })
  await clickText(guest, 'join')
  const seesGold = (want) => guest.waitForFunction(
    (sel, w) => {
      const v = document.querySelector(sel)
      if (!v?.videoWidth) return false
      const c = document.createElement('canvas')
      c.width = 160
      c.height = 120
      const x = c.getContext('2d')
      x.drawImage(v, 0, 0, 160, 120)
      const d = x.getImageData(0, 0, 160, 120).data
      let n = 0
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 233) < 35 && Math.abs(d[i + 1] - 185) < 35 && d[i + 2] < 110) n++
      window.goldSeen = n
      return w ? n > 150 : n < 30
    },
    { timeout: 25000, polling: 300 }, THEIRS, want,
  ).then(() => true, () => false)
  check(await seesGold(true), 'guest sees the crown the host put on before they arrived')
  await host.screenshot({ path: `${OUT}/phone-pair.png` })
  await guest.screenshot({ path: `${OUT}/desktop-pair.png` })
  check((await overflow(host)) <= 2, 'phone two-person setup does not scroll')
  check((await overflow(guest)) <= 2, 'desktop two-person setup does not scroll')
  await host.click(item(4))
  if (!(await seesGold(false))) {
    check(false, `taking it off mid-call reaches the guest (gold ${await guest.evaluate(() => window.goldSeen)}, rail ${await pressed(host)})`)
    await grab(guest, THEIRS, 'guest-after-off')
    await grab(host, MINE, 'host-after-off')
  } else check(true, 'taking it off mid-call reaches the guest')
  await host.click(item(4))
  check(await seesGold(true), 'putting it on mid-call reaches the guest')
}

try {
  const face = await makeFaceVideo()
  const parts = { solo, phone, denied, broken, pair }
  await Promise.all(
    Object.entries(parts).map(async ([name, part]) => {
      const browser = await launch(face)
      await part(browser).catch((err) => check(false, `${name}: ${err.message}`))
      await browser.close()
    }),
  )
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
console.log(failures ? `${failures} FAILURE(S)` : 'ALL PASSED')
process.exit(failures ? 1 : 0)
