// End-to-end test: two isolated headless Chrome contexts with fake cameras,
// connecting through the real public PeerJS broker (needs internet).
// Usage: npm run dev   (in another terminal), then: npm run e2e [url] [screenshot-dir]
// Set CHROME_PATH if Chrome isn't in the default macOS location.
import { createHash } from 'node:crypto'
import puppeteer from 'puppeteer-core'

const URL_BASE = process.argv[2] ?? 'http://localhost:5173/'
const OUT = process.argv[3] ?? 'e2e-shots'
await import('node:fs').then((fs) => fs.mkdirSync(OUT, { recursive: true }))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
})

async function newPage(name) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport({ width: 1100, height: 900 })
  page.on('console', (m) => {
    if (['error', 'warn'].includes(m.type())) log(`[${name} ${m.type()}]`, m.text().slice(0, 200))
  })
  page.on('pageerror', (e) => log(`[${name} pageerror]`, e.message))
  return page
}

const clickText = async (page, text) => {
  const el = await page.waitForSelector(`::-p-text(${text})`, { timeout: 15000 })
  await el.click()
}
// Poll the visible text: React updates text nodes in place, which ::-p-text's
// mutation-based waiting can miss until some unrelated DOM change happens.
const waitText = (page, text, timeout = 30000) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout, polling: 250 }, text)
const stripHash = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('canvas[aria-label="Your finished photo strip"]')
    return c ? c.toDataURL('image/png') : null
  })
const sha = (s) => createHash('sha1').update(s ?? '').digest('hex').slice(0, 12)

let failures = 0
const check = (ok, what) => {
  log(ok ? 'PASS' : 'FAIL', what)
  if (!ok) failures++
}

try {
  // ---- host
  const A = await newPage('host')
  await A.goto(URL_BASE)
  await A.click('button[aria-label="enter the booth"]')
  await clickText(A, 'create a room')
  const codeEl = await A.waitForSelector('.badge-code', { timeout: 20000 })
  await waitText(A, 'waiting for your person', 20000)
  const code = (await codeEl.evaluate((e) => e.textContent)).replace('-', '')
  log('room code', code)

  // ---- guest via link
  const B = await newPage('guest')
  await B.goto(`${URL_BASE}?room=${code}`)
  await B.click('button[aria-label="enter the booth"]')
  await waitText(B, 'been invited')
  await clickText(B, 'join')
  await waitText(A, 'both in the booth', 30000)
  await waitText(B, 'both in the booth', 30000)
  check(true, 'host and guest connected')

  // partner video arrives on both sides
  const hasPartnerVideo = (p) =>
    p.waitForFunction(() => {
      const v = document.querySelector('video[aria-label$="’s camera"]')
      return v && v.srcObject && v.videoWidth > 0
    }, { timeout: 20000 }).then(() => true, () => false)
  check(await hasPartnerVideo(A), 'host sees guest video')
  check(await hasPartnerVideo(B), 'guest sees host video')

  // settings sync both ways
  await B.click('button[aria-label^="film:"]')
  await A.waitForSelector('button[aria-label^="film: b&w"]', { timeout: 5000 }).then(
    () => check(true, 'guest → host settings sync (B&W)'),
    () => check(false, 'guest → host settings sync (B&W)'),
  )
  await A.click('button[aria-label="next frame"]')
  await B.waitForFunction(() => document.body.textContent.toLowerCase().includes('love notes'), { timeout: 5000 }).then(
    () => check(true, 'host → guest settings sync (frame)'),
    () => check(false, 'host → guest settings sync (frame)'),
  )

  // third person is turned away while two are in
  const C = await newPage('third')
  await C.goto(`${URL_BASE}?room=${code}`)
  await C.click('button[aria-label="enter the booth"]')
  await clickText(C, 'join')
  await waitText(C, 'This booth is full', 30000).then(
    () => check(true, 'third join → booth is full'),
    () => check(false, 'third join → booth is full'),
  )
  await C.close()
  check(!(await A.evaluate(() => document.querySelector('.status')?.innerText.includes('waiting for your person'))), 'original pair undisturbed by third join')

  // both ready → shoot
  await A.click('.machine-btn')
  await B.click('.machine-btn')
  await waitText(A, 'photo 1 of 4', 10000)
  await waitText(B, 'photo 1 of 4', 10000)
  check(true, 'both-ready gate starts shoot on both sides')
  await A.screenshot({ path: `${OUT}/shoot-host.png` })

  // cheer from guest shows on host
  await B.click('button[aria-label="send a heart"]')
  await A.waitForSelector('.cheer .from', { timeout: 5000 }).then(
    () => check(true, 'cheer arrives on partner screen'),
    () => check(false, 'cheer arrives on partner screen'),
  )

  await waitText(A, 'your strip!', 60000)
  await waitText(B, 'your strip!', 60000)
  check(true, 'all four frames captured; both at print moment')

  // caption sync, then compare exports
  await A.type('#caption', 'us, far apart')
  await B.waitForFunction(() => document.querySelector('#caption')?.value === 'us, far apart', { timeout: 5000 }).then(
    () => check(true, 'caption syncs'),
    () => check(false, 'caption syncs'),
  )
  await new Promise((r) => setTimeout(r, 3500)) // print animation + recompose
  const [ha, hb] = [sha(await stripHash(A)), sha(await stripHash(B))]
  log('strip hashes', ha, hb)
  check(ha === hb && ha !== sha(null), 'both strips are pixel-identical')
  await A.screenshot({ path: `${OUT}/print-host.png`, fullPage: true })

  // retake a single frame
  await A.click('button[aria-label="Retake photo 2"]')
  await waitText(B, 'photo 2 of 4', 8000).then(
    () => check(true, 'retake-frame reaches partner'),
    () => check(false, 'retake-frame reaches partner'),
  )
  await waitText(A, 'your strip!', 30000)
  await waitText(B, 'your strip!', 30000)
  await new Promise((r) => setTimeout(r, 3500))
  const [ha2, hb2] = [sha(await stripHash(A)), sha(await stripHash(B))]
  check(ha2 === hb2 && ha2 !== ha, 'retaken strip identical on both and differs from before')

  // partner leaves → host keeps strip, sees banner
  await B.close()
  await waitText(A, 'left the booth', 20000).then(
    () => check(true, 'partner-left detected'),
    () => check(false, 'partner-left detected'),
  )

  // ---- solo: one person takes every photo
  const S = await newPage('solo')
  await S.goto(URL_BASE)
  await S.click('button[aria-label="enter the booth"]')
  await clickText(S, 'go solo')
  // 6 photos (two columns), no text. Solo has no side-by-side mode.
  await (await S.waitForSelector('button[aria-label^="photos:"]')).click()
  check(!(await S.$('button[aria-label^="mode:"]')), 'solo: no together/turns switch')
  await S.click('button[aria-label^="text:"]')
  await S.waitForSelector('button[aria-label^="text: hide"]')
  await S.click('.machine-btn')
  await waitText(S, 'photo 1 of 6', 10000).then(
    () => check(true, 'solo: 6-photo shoot starts'),
    () => check(false, 'solo: 6-photo shoot starts'),
  )
  await waitText(S, 'your strip!', 90000)
  check(true, 'solo completes a strip with no partner')
  await new Promise((r) => setTimeout(r, 3500))
  const dims = await S.evaluate(() => {
    const c = document.querySelector('canvas[aria-label="Your finished photo strip"]')
    return { w: c?.width, h: c?.height, retakes: document.querySelectorAll('button[aria-label^="Retake photo"]').length }
  })
  log('solo 6-photo no-text strip', dims)
  check(dims.w === 1716 && dims.h === 60 + 3 * 585 + 2 * 36 + 90 && dims.retakes === 6, 'solo + 6 photos + hidden text → 2 columns × 3 rows, 6 retake buttons')
  await S.screenshot({ path: `${OUT}/print-solo.png`, fullPage: true })

  // bad code
  const D = await newPage('badcode')
  await D.goto(`${URL_BASE}?room=ZZZZ2222`)
  await D.click('button[aria-label="enter the booth"]')
  await clickText(D, 'join')
  await waitText(D, 'No booth with that code', 30000).then(
    () => check(true, 'wrong code → plain-language error'),
    () => check(false, 'wrong code → plain-language error'),
  )
} catch (err) {
  failures++
  log('ERROR', err.message)
} finally {
  await browser.close()
  log(failures ? `${failures} FAILURE(S)` : 'ALL PASSED')
  process.exit(failures ? 1 : 0)
}
