// Hold the large Makoko backgrounds until the user has moved to Oshodi.
// The first pair is enough for the scene and the local forecast to work.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { browser } from './browser.mjs'
import { sample } from '../tests/fixtures.mjs'

const b = await browser()
const release = Promise.withResolvers()
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const errors = []
  p.on('pageerror', (error) => errors.push(error.message))
  await p.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name === 'webgl2' ? null : context.call(this, name, ...args)
    }
    window.painted = []
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (this.canvas.id === 'view' && image.src) window.painted.push(new URL(image.src).pathname)
      return draw.call(this, image, ...args)
    }
  })
  await p.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: sample(2, new URL(route.request().url()).searchParams.get('timezone')),
    }),
  )
  const received = []
  const requested = []
  await p.route('https://window.invalid/**', async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1)
    if (!/^[\w.-]*$/.test(name)) return route.abort()
    if (name.endsWith('.webp')) requested.push(name)
    if (/^makoko(-lights)?\.webp$/.test(name)) {
      await release.promise
      received.push(name)
    }
    return route.fulfill({ path: join('dist', name || 'index.html') })
  })
  const shown = async (name) =>
    p.waitForFunction(
      (name) =>
        document.querySelector('#summary')?.textContent.includes(name) &&
        document.querySelector('#now')?.dataset.mode === 'live',
      name,
      { timeout: 6000 },
    )
  const painted = async (path) =>
    p.waitForFunction((path) => window.painted.includes(path), path, { timeout: 6000 })
  await p.goto('https://window.invalid/#makoko', { waitUntil: 'domcontentloaded' })
  await shown('Makoko')
  await painted('/makoko.small.webp')
  assert.deepEqual(requested.sort(), ['makoko-lights.small.webp', 'makoko.small.webp', 'room.small.webp'])
  const highRes = ['makoko', 'makoko-lights', 'room'].map((name) =>
    p.waitForRequest('**/' + name + '.webp', { timeout: 6000 }),
  )
  await p.setViewportSize({ width: 1280, height: 900 })
  await Promise.all(highRes)
  assert.equal(received.length, 0)
  await p.keyboard.press(']')
  await shown('Oshodi')
  await painted('/oshodi.webp')
  await p.evaluate(() => {
    window.painted.length = 0
  })
  release.resolve()
  await p.waitForTimeout(400)
  assert.equal(received.length, 2)
  assert.equal(await p.evaluate(() => window.painted.some((x) => x.includes('makoko'))), false)
  await p.keyboard.press('[')
  await shown('Makoko')
  await painted('/makoko.webp')
  await p.setViewportSize({ width: 430, height: 932 })
  await p.waitForFunction(() => document.querySelector('#view').width < 430)
  await p.keyboard.press(']')
  await shown('Oshodi')
  await p.keyboard.press(']')
  await shown('Tarkwa Bay')
  await painted('/tarkwa.small.webp')
  await p.keyboard.press('2')
  await shown('Tokyo')
  await painted('/tokyo.small.webp')
  assert.deepEqual(requested.filter((file) => /^(tarkwa|tokyo)/.test(file)).sort(), [
    'tarkwa-lights.small.webp',
    'tarkwa.small.webp',
    'tokyo-lights.small.webp',
    'tokyo.small.webp',
  ])
  assert.deepEqual(errors, [])
  console.log('The compact scene shows live weather immediately and late downloads stay in their own view.')
} finally {
  release.resolve()
  await b.close()
}
