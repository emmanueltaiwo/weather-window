// Run against the built files or a public deployment. Let the app make
// its normal Open-Meteo requests from Chrome in either case.
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { browser } from './browser.mjs'
import { cities, lagosViews, viewSlug, parseForecast, displayClock, localHour } from '../src/weather.ts'
const target = process.argv[2] ?? 'dist'
const hosted = /^https:\/\//.test(target)
const entry = hosted ? new URL(target).href : 'https://window.invalid/'
const root = hosted ? '' : resolve(target)
const b = await browser()
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const problems = []
  p.on('pageerror', (e) => problems.push(e.message))
  if (!hosted)
    await p.route('https://window.invalid/**', async (route) => {
      const file = new URL(route.request().url()).pathname.slice(1)
      if (!/^[\w.-]*$/.test(file)) return route.abort()
      await route.fulfill({ path: join(root, file || 'index.html') })
    })
  const places = [...lagosViews, ...cities.slice(1)]
  for (const i of [2, 0, 1, 3, 4, 5, 6, 7, 8]) {
    const place = places[i]
    const [city, area] = i < lagosViews.length ? [0, i] : [i - lagosViews.length + 1, 0]
    const hash = '#' + viewSlug(city, area)
    const requested = p.waitForResponse(
      (r) => {
        const u = new URL(r.url())
        return (
          r.ok() &&
          u.hostname === 'api.open-meteo.com' &&
          Number(u.searchParams.get('latitude')) === place.lat &&
          Number(u.searchParams.get('longitude')) === place.lon
        )
      },
      { timeout: hosted ? 60000 : 12500 },
    )
    async function select() {
      if (i === 2) await p.goto(entry + hash, { waitUntil: 'domcontentloaded' })
      else if (city === 0) {
        await p.locator('#choose-view').tap()
        await p.locator('#gallery button').nth(area).tap()
      } else await p.locator('#cities button').nth(city).tap()
    }
    const [res] = await Promise.all([requested, select()])
    const data = await res.json()
    const w = parseForecast(city, data, new Date(), area)
    await p.waitForFunction(
      (name) =>
        document.querySelector('#summary')?.textContent.includes(name) &&
        document.querySelector('#now')?.dataset.mode === 'live',
      place.name,
      { timeout: 5000 },
    )
    assert.equal(new URL(p.url()).hash, hash)
    assert.equal(await p.locator('#temp').innerText(), Math.round(data.current.temperature_2m) + '°')
    assert.equal(await p.locator('#condition').textContent(), w.label)
    const stamp = displayClock(localHour(city, new Date(data.current.time * 1000)))
    assert.equal(await p.locator('#source').innerText(), 'Open-Meteo · ' + stamp)
    await p.locator('#now').tap()
    assert.equal(
      await p.locator('#report-title').innerText(),
      data.current.temperature_2m.toFixed(1) + '°C · ' + w.label,
    )
    const details = await p.locator('#measurements dd').allInnerTexts()
    assert.equal(details[0], data.current.apparent_temperature.toFixed(1) + '°C')
    assert.equal(details[1], Math.round(data.current.relative_humidity_2m) + '%')
    assert.equal(details[2].split(' ')[0], String(Math.round(data.current.wind_speed_10m)))
    assert.equal(details[3], Math.round(data.current.cloud_cover) + '%')
    assert.equal(details[4], data.current.precipitation.toFixed(2) + ' mm')
    assert.equal(details[6], displayClock(localHour(city, new Date(data.daily.sunrise[0] * 1000))))
    assert.equal(details[7], displayClock(localHour(city, new Date(data.daily.sunset[0] * 1000))))
    await p.locator('#close-report').tap()
    console.log(place.name, stamp, w.temperature + '°C', w.label, '·', details.slice(1, 4).join(', '))
  }
  assert.deepEqual(problems, [])
} finally {
  await b.close()
}
