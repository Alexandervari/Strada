import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const host = '127.0.0.1'
const port = 4178
const url = `http://${host}:${port}/tests/browser/babylon-smoke.html`
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', host, '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe']
})
let serverOutput = ''
server.stdout.on('data', chunk => { serverOutput += chunk.toString() })
server.stderr.on('data', chunk => { serverOutput += chunk.toString() })

let browser
try {
  let ready = false
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(url)
      if (response.ok) {
        ready = true
        break
      }
    } catch {}
    if (server.exitCode !== null) break
    await delay(250)
  }
  if (!ready) throw new Error(`Vite did not become ready.\n${serverOutput}`)

  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader'
    ]
  })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.stack || error.message))
  page.on('console', message => {
    if (message.type() === 'error') pageErrors.push(message.text())
  })

  await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
  await page.waitForFunction(() => window.__babylonSmoke?.done === true, undefined, { timeout: 45000 })
  const result = await page.evaluate(() => window.__babylonSmoke)

  if (!result?.ok) throw new Error(`Babylon browser smoke failed: ${result?.error || 'no result'}`)
  if (result.errors?.length) throw new Error(`Babylon cleanup errors: ${result.errors.join('\n')}`)
  const shaderErrors = pageErrors.filter(message => /shader|compil|linker|webgl error|babylon/i.test(message))
  if (shaderErrors.length) throw new Error(`Browser reported rendering errors:\n${shaderErrors.join('\n')}`)

  process.stdout.write(JSON.stringify({
    ok: true,
    backend: result.backend,
    webgl2: result.webgl2,
    prepass: result.prepass,
    stages: result.stages,
    consoleErrors: pageErrors.length
  }, null, 2) + '\n')
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
