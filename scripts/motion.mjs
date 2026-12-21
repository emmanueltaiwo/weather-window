// Verify that visible action continues under real-mode weather, independent
// of cloud and raindrop animation. Tests intercept the forecast in Chromium.
import assert from 'node:assert/strict'
import { appUrl, browser } from './browser.mjs'
import { cities, lagosViews, viewSlug } from '../src/weather.ts'
import { sample } from '../tests/fixtures.mjs'
const b = await browser()
try {
  const page = await b.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const errors = [],
    forecastPoints = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.route('https://api.open-meteo.com/**', async (route) => {
    const url = new URL(route.request().url())
    const lat = Number(url.searchParams.get('latitude')),
      lon = Number(url.searchParams.get('longitude'))
    const json = sample(2, url.searchParams.get('timezone'))
    forecastPoints.push([lat, lon])
    json.current.temperature_2m = 23.25 + forecastPoints.length
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json })
  })
  await page.addInitScript(() => {
    const canvases = new Set()
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === '2d') canvases.add(this)
      return context.call(this, type, ...args)
    }
    // Read only the independent foreground layer, before weather and glass.
    let prev
    window.diff = () => {
      const canvas = Array.from(canvases).find((c) => c.width === 1536 && c.height === 704)
      if (!canvas) throw Error('Missing moving foreground')
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      let changed = 0
      if (prev) for (let i = 3; i < data.length; i += 4) if (Math.abs(prev[i] - data[i]) > 24) changed++
      prev = data
      return changed
    }
  })
  const entries = [...lagosViews, ...cities.slice(1)]
  for (const [i, place] of entries.entries()) {
    const slug = i < lagosViews.length ? viewSlug(0, i) : viewSlug(i - lagosViews.length + 1)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(appUrl + '#' + slug)
    await page.waitForFunction(
      (name) =>
        document.querySelector('#summary')?.textContent.includes(name) &&
        document.querySelector('#now')?.dataset.mode === 'live',
      place.name,
    )
    await page.waitForSelector('#shade', { state: 'hidden' })
    assert.deepEqual(forecastPoints.at(-1), [place.lat, place.lon])
    assert.equal(await page.locator('#temp').innerText(), 24 + i + '°')
    await page.waitForTimeout(200)
    await page.evaluate(() => window.diff())
    await page.waitForTimeout(600)
    const changed = await page.evaluate(() => window.diff())
    assert(changed > 320, slug + ' has no visible movement, only ' + changed + ' pixels changed')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForSelector('body.reduce')
    await page.waitForTimeout(100)
    await page.evaluate(() => window.diff())
    await page.waitForTimeout(190)
    assert.equal(await page.evaluate(() => window.diff()), 0, slug + ' did not pause')
    console.log(place.name, changed, 'foreground pixels changed, zero after Reduce Motion')
  }
  assert.equal(entries.length, forecastPoints.length)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
