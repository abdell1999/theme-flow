// Real-browser check: builds the package, serves it on 127.0.0.1 and drives the Chromium
// installed by Playwright: live prefers-color-scheme, sync between two pages, the early copy and a custom element target.
// Not part of `test`.
// Usage: pnpm browser-check   (exit code 0 only if every check passed)
// Chromium: CHROMIUM_PATH if set, otherwise the one Playwright installed (`npx playwright-core install chromium`).
import { execFileSync, execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(pkgDir, 'dist')

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>theme-flow check</title></head>
<body><x-app></x-app><script type="module">
import * as m from '/dist/index.js'
window.themeFlow = m
customElements.define('x-app', class extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<p>inside</p>' }
})
document.body.dataset.ready = '1'
</script></body></html>`

// The storage answers after 500 ms. The module records the class right after creating the controller.
const EARLY_PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>theme-flow early copy</title></head>
<body><script type="module">
import { createThemeController } from '/dist/index.js'
const storage = {
  get: () => new Promise((resolve) => setTimeout(() => resolve('dark'), 500)),
  set: () => {},
}
const controller = createThemeController({ storage, earlyCopy: 'tf-early' })
document.body.dataset.checked = String(document.documentElement.classList.contains('dark'))
document.body.dataset.readyAtCheck = String(controller.state.ready)
window.controller = controller
document.body.dataset.ready = '1'
</script></body></html>`

const MIME = { '.js': 'text/javascript; charset=utf-8', '.map': 'application/json', '.ts': 'text/plain' }

// ---------------------------------------------------------------- server

const sockets = new Set()

async function handle(req, res) {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  if (path === '/' || path === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    return res.end(PAGE)
  }
  if (path === '/early.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    return res.end(EARLY_PAGE)
  }
  if (path.startsWith('/dist/')) {
    const file = normalize(join(pkgDir, decodeURIComponent(path)))
    if (!file.startsWith(distDir + sep)) { res.writeHead(403); return res.end() }
    try {
      const data = await readFile(file)
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
      return res.end(data)
    } catch {
      res.writeHead(404)
      return res.end()
    }
  }
  res.writeHead(404)
  res.end()
}

function startServer() {
  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      console.error('server error', error)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

function stopServer(server) {
  for (const socket of sockets) socket.destroy()
  sockets.clear()
  return new Promise((resolve) => server.close(() => resolve()))
}

// ---------------------------------------------------------------- checks

const results = []

/** Runs one check. `fn` returns a failure reason, or nothing; it may call `note` to add detail to the PASS line. */
async function check(name, fn) {
  let detail = ''
  const note = (text) => { detail = ` (${text})` }
  try {
    const reason = await fn(note)
    if (reason) {
      results.push(false)
      console.log(`FAIL ${name}: ${reason}`)
    } else {
      results.push(true)
      console.log(`PASS ${name}${detail}`)
    }
  } catch (error) {
    results.push(false)
    console.log(`FAIL ${name}: ${error?.stack ?? error}`)
  }
}

async function load(page, url) {
  await page.goto(url)
  await page.waitForFunction(() => document.body.dataset.ready === '1')
}

const hasDark = (page) => page.evaluate(() => document.documentElement.classList.contains('dark'))

/** Waits until `<html>` has (or lacks) the dark class; returns the final value. */
async function waitDark(page, expected) {
  try {
    await page.waitForFunction((e) => document.documentElement.classList.contains('dark') === e, expected, { timeout: 3000 })
  } catch {}
  return hasDark(page)
}

/** CHROMIUM_PATH if it exists, otherwise Playwright's own Chromium if installed, otherwise null. */
function findChromium() {
  const fromEnv = process.env.CHROMIUM_PATH
  if (fromEnv && existsSync(fromEnv)) return fromEnv
  let bundled = null
  try { bundled = chromium.executablePath() } catch {}
  return bundled && existsSync(bundled) ? bundled : null
}

/** Builds with the pnpm running this script when there is one, otherwise through npx. */
function build() {
  const pm = process.env.npm_execpath
  if (pm && /pnpm/i.test(pm)) {
    if (/\.[cm]?js$/i.test(pm)) execFileSync(process.execPath, [pm, 'build'], { cwd: pkgDir, stdio: 'inherit' })
    else execFileSync(pm, ['build'], { cwd: pkgDir, stdio: 'inherit', shell: true })
  } else {
    execSync('npx -y pnpm@10 build', { cwd: pkgDir, stdio: 'inherit', shell: true })
  }
}

async function main() {
  const executablePath = findChromium()
  if (!executablePath) {
    console.log('FAIL no Chromium found: set CHROMIUM_PATH to a Chromium/Chrome executable, or run `npx playwright-core install chromium`')
    return 1
  }
  console.log('Building...')
  build()

  let server
  let browser
  try {
    server = await startServer()
    const base = `http://127.0.0.1:${server.address().port}`
    console.log(`Serving on ${base}, Chromium ${executablePath}`)
    browser = await chromium.launch({ executablePath, headless: true })

    await check('prefers-color-scheme: dark adds the class, switching to light removes it, with the page open', async (note) => {
      const context = await browser.newContext()
      try {
        const page = await context.newPage()
        await page.emulateMedia({ colorScheme: 'dark' })
        await load(page, base + '/')
        await page.evaluate(() => { window.theme = window.themeFlow.createThemeController() })
        if (!(await hasDark(page))) return 'no dark class with the OS in dark'
        await page.emulateMedia({ colorScheme: 'light' })
        if (await waitDark(page, false)) return 'dark class still there after the OS went light'
        await page.emulateMedia({ colorScheme: 'dark' })
        if (!(await waitDark(page, true))) return 'dark class missing after the OS went dark again'
        note('dark, light, dark')
      } finally {
        await context.close()
      }
    })

    await check('two pages of one origin: setPreference("dark") in A reaches B without a reload', async (note) => {
      const context = await browser.newContext()
      try {
        await context.addInitScript(() => localStorage.setItem('tf-sync', 'light'))
        const a = await context.newPage()
        const b = await context.newPage()
        await a.emulateMedia({ colorScheme: 'light' })
        await b.emulateMedia({ colorScheme: 'light' })
        await load(a, base + '/')
        await load(b, base + '/')
        await a.evaluate(`window.theme = themeFlow.createThemeController({ storage: themeFlow.localStorageStorage('tf-sync') })`)
        await b.evaluate(`window.theme = themeFlow.createThemeController({ storage: themeFlow.localStorageStorage('tf-sync') })`)
        if (await hasDark(a) || await hasDark(b)) return 'dark class before the change'
        await a.evaluate(() => window.theme.setPreference('dark'))
        if (!(await hasDark(a))) return 'page A did not get the class'
        if (!(await waitDark(b, true))) return 'page B did not get the class'
        const pref = await b.evaluate(() => window.theme.state.preference)
        if (pref !== 'dark') return `page B preference is ${pref}`
        note('B followed A')
      } finally {
        await context.close()
      }
    })

    await check('early copy: the class is on before the 500 ms storage answers', async (note) => {
      const context = await browser.newContext()
      try {
        await context.addInitScript(() => localStorage.setItem('tf-early', 'dark'))
        const page = await context.newPage()
        await page.emulateMedia({ colorScheme: 'light' })
        await load(page, base + '/early.html')
        const r = await page.evaluate(() => ({
          checked: document.body.dataset.checked,
          readyAtCheck: document.body.dataset.readyAtCheck,
        }))
        if (r.readyAtCheck !== 'false') return `controller was already ready at the check (${r.readyAtCheck}), so the storage was not pending`
        if (r.checked !== 'true') return 'no dark class right after creating the controller'
        await page.waitForFunction(() => window.controller.state.ready, null, { timeout: 3000 })
        if (!(await hasDark(page))) return 'dark class lost once the storage answered'
        note('class present at creation, storage answered later')
      } finally {
        await context.close()
      }
    })

    await check('apply target on a custom element with a shadow root: the class goes on the element', async (note) => {
      const context = await browser.newContext()
      try {
        const page = await context.newPage()
        await page.emulateMedia({ colorScheme: 'dark' })
        await load(page, base + '/')
        const r = await page.evaluate(() => {
          const el = document.querySelector('x-app')
          const theme = window.themeFlow.createThemeController({ apply: { target: () => document.querySelector('x-app') } })
          return {
            hasShadow: !!el.shadowRoot,
            onElement: el.classList.contains('dark'),
            onHtml: document.documentElement.classList.contains('dark'),
            preference: theme.state.preference,
          }
        })
        if (!r.hasShadow) return 'the custom element has no shadow root'
        if (!r.onElement) return 'no dark class on the element'
        if (r.onHtml) return 'the class also went on <html>'
        note('x-app has the class, <html> does not')
      } finally {
        await context.close()
      }
    })
  } finally {
    if (browser) await browser.close().catch((e) => console.error('closing browser:', e))
    if (server) await stopServer(server)
  }

  const failed = results.filter((ok) => !ok).length
  console.log(failed === 0 ? `All ${results.length} checks passed` : `${failed} of ${results.length} checks failed`)
  return failed === 0 ? 0 : 1
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error)
    process.exit(1)
  },
)
