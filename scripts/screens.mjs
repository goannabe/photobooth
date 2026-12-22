// Screenshot the solo flow at the brief's two sizes (390×844, 1280×800).
// Usage: npm run dev (another terminal), then: node scripts/screens.mjs [out-dir] [url]
import fs from 'node:fs'
import puppeteer from 'puppeteer-core'

const OUT = process.argv[2] ?? 'e2e-shots/screens'
const URL_BASE = process.argv[3] ?? 'http://localhost:5173/'
fs.mkdirSync(OUT, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sizes = [
  ['phone', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ['desktop', { width: 1280, height: 800, deviceScaleFactor: 1 }],
]
const errors = []
for (const [name, viewport] of sizes) {
  const ctx = await browser.createBrowserContext()
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  p.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`))
  await p.setViewport(viewport)
  await p.goto(URL_BASE)
  await sleep(700)
  const scroll = async (label) => {
    const s = await p.evaluate(() => {
      const el = document.querySelector('.screen')
      return el ? el.scrollHeight - el.clientHeight : 0
    })
    if (s > 2) errors.push(`${name}/${label}: screen scrolls by ${s}px`)
  }
  const shot = async (label) => {
    await scroll(label)
    await p.screenshot({ path: `${OUT}/${name}-${label}.png` })
  }
  await shot('1-entrance')
  await p.click('button[aria-label="enter the booth"]')
  await sleep(1300)
  await shot('2-gate')
  await (await p.waitForSelector('::-p-text(go solo)')).click()
  await sleep(2500)
  await shot('3-setup')
  await p.click('.machine-btn')
  await p.waitForFunction(() => document.body.innerText.includes('photo 1 of'), { timeout: 10000 })
  await p.waitForSelector('.countdown-num', { timeout: 10000 })
  await sleep(600)
  await shot('4-shoot')
  await p.waitForFunction(() => document.body.innerText.includes('your strip!'), { timeout: 90000 })
  await sleep(3500)
  await p.screenshot({ path: `${OUT}/${name}-5-print.png`, fullPage: true })
  await ctx.close()
}
await browser.close()
console.log(errors.length ? errors.join('\n') : 'no console errors, no scrolling screens')
