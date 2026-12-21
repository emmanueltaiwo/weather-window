import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cities,
  lagosViews,
  viewSlug,
  viewFromHash,
  phase,
  scene,
  clamp,
  smooth,
  temperature,
  wrap,
  condition,
  displayClock,
  localHour,
  forecastURL,
  parseForecast,
} from '../src/weather.ts'
import { Session } from '../src/session.ts'

const date = new Date('2026-04-27T18:43Z')
import { sample } from './fixtures.mjs'

test('the city clocks include DST and do not depend on the viewing timezone', () => {
  assert.deepEqual(
    cities.map((_, i) => displayClock(localHour(i, date), true)),
    ['19:43', '03:43', '19:43', '14:43'],
  )
  const winter = new Date('2026-12-16T18:43Z')
  assert.deepEqual(
    cities.map((_, i) => displayClock(localHour(i, winter), true)),
    ['19:43', '03:43', '18:43', '13:43'],
  )
})
test('clock wraps, including rounding over midnight', () => {
  assert.equal(displayClock(0), '12:00 AM')
  assert.equal(displayClock(12), '12:00 PM')
  assert.equal(displayClock(23.999), '12:00 AM')
  assert.equal(displayClock(23.999, true), '00:00')
  assert.equal(displayClock(-0.5), '11:30 PM')
  assert.equal(displayClock(48.75, true), '00:45')
  assert.equal(wrap(-30.5), 17.5)
  assert.equal(smooth(0, 1, clamp(1.35)), 1)
})
test('all four sun paths cross the horizon twice and are continuous at midnight', () => {
  for (let i = 0; i < cities.length; i++) {
    const w = scene(i)
    const at = (hour) => phase({ ...w, hour })
    for (let h = 0; h < 24; h += 1 / 12) {
      const p = at(h)
      for (const v of Object.values(p)) assert(Number.isFinite(v))
      assert(p.storm >= 0 && p.storm <= 1)
      assert(p.day >= 0 && p.day <= 1)
    }
    assert(Math.abs(at(w.rise).altitude) < 1e-7)
    assert(Math.abs(at(w.set).altitude) < 1e-7)
    assert(at((w.set + w.rise) / 2).day === 1)
    assert(Math.abs(at(23.999).altitude - at(0.001).altitude) < 0.002)
    assert.equal(at(0).night, 1)
  }
})
test('weather bands cover dry, wet, snow, thunder, mist and unit switching', () => {
  const sky = scene(0)
  assert.equal(temperature(0, { ...sky, hour: 15 }, true), 86)
  assert.equal(temperature(0, { ...sky, hour: 15 }), 30)
  assert.deepEqual(
    [0.01, 0.08, 0.3, 0.63, 0.97].map((rain) => condition({ ...sky, rain })),
    ['Partly cloudy', 'Drizzle', 'Rain', 'Heavy rain', 'Thunderstorm'],
  )
  for (const [code, label] of [
    [95, 'Thunderstorm'],
    [99, 'Thunder & hail'],
    [53, 'Drizzle'],
    [63, 'Rain'],
    [80, 'Light showers'],
    [82, 'Heavy showers'],
    [71, 'Light snow'],
    [45, 'Fog'],
    [0, 'Clear'],
    [3, 'Overcast'],
  ]) {
    const w = parseForecast(1, sample(code, 'Asia/Tokyo', date), date)
    assert.equal(w.label, label)
    assert.equal(w.rise, 5.5)
    assert.equal(w.set, 18.6)
    assert.equal(temperature(1, w), 19)
    assert.equal(temperature(1, w, true), 66)
    assert.equal(w.snow > 0, code === 71)
    assert.equal(w.rain > 0.78, code >= 95)
  }
})
test('requests contain only fixed city data and invalid forecasts never become live', () => {
  for (let i = 0; i < cities.length; i++) {
    const url = new URL(forecastURL(i))
    assert.equal(url.hostname, 'api.open-meteo.com')
    assert.equal(url.searchParams.get('timezone'), cities[i].zone)
    assert.equal(Number(url.searchParams.get('latitude')), cities[i].lat)
    assert.equal(Number(url.searchParams.get('longitude')), cities[i].lon)
  }
  for (const x of [
    null,
    {},
    { error: true },
    { ...sample(), current: { ...sample().current, temperature_2m: null } },
    { ...sample(), daily: { sunrise: ['24:45'], sunset: [] } },
  ]) {
    assert.throws(() => parseForecast(0, x, date))
  }
})
test('scene memory is local to each city and resets reliably', () => {
  const s = new Session()
  s.to({ hour: 26, rain: 1 }, 0, 1)
  s.advance(1.5)
  assert.equal(s.current.hour, 2)
  assert.equal(s.current.rain, 1)
  s.choose(2)
  assert.equal(s.current.rain, scene(2).rain)
  s.choose(0)
  assert.equal(s.current.rain, 1)
  s.reset()
  assert.deepEqual(s.current, scene(0))
})
test('stale responses and cancellations cannot overwrite a newer selection', async (t) => {
  const replies = []
  t.mock.method(
    globalThis,
    'fetch',
    (url, options) =>
      new Promise((resolve) => {
        replies.push({
          url,
          signal: options.signal,
          send: (data) => resolve({ ok: true, json: async () => data }),
        })
      }),
  )
  const s = new Session()
  const first = s.now()
  s.choose(2)
  assert.equal(replies.length, 2)
  assert(replies[0].signal.aborted)
  replies[1].send(sample(73, 'Europe/London'))
  await new Promise((r) => setImmediate(r))
  assert.equal(s.mode, 'live')
  replies[0].send(sample(95))
  await first
  assert.equal(s.current.label, 'Snow')
  assert.equal(s.city, 2)
  s.stop()
  assert.deepEqual(s.current, scene(2))
  await s.now()
  assert.equal(replies.length, 2)
  assert.equal(s.current.label, 'Snow')
  s.play()
  assert.equal(s.mode, 'play')
  assert.equal(s.current.label, undefined)
})
test('network failure keeps a playable view and says live data is unavailable', async (t) => {
  const s = new Session()
  const alerts = []
  s.transient = (v) => alerts.push(v)
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline')
  })
  await s.now()
  assert.equal(s.mode, 'offline')
  assert.equal(s.wantsLive, true)
  assert.equal(s.pending, false)
  assert.match(alerts[0], /unavailable/)
  assert.deepEqual(s.current, scene(0))
})

test('each landscape has a shareable address and each Lagos point has separate coordinates', () => {
  const routes = [...lagosViews.map((_, area) => [0, area]), [1, 0], [2, 0], [3, 0]]
  const urls = new Set()
  for (const [city, area] of routes) {
    const slug = viewSlug(city, area)
    assert.deepEqual(viewFromHash('#' + slug), { city, area })
    const url = new URL(forecastURL(city, area))
    assert.equal(url.searchParams.get('timezone'), cities[city].zone)
    urls.add(url.href)
  }
  assert.equal(urls.size, 9)
  assert.equal(viewFromHash('#bad'), undefined)
  assert.deepEqual(viewFromHash('#Tarkwa-Bay'), { city: 0, area: 5 })
  assert.equal(viewSlug(0, 0), 'ikoyi')
})
test('Lagos keeps the same simulated hour, rain and preferred view across a return visit', () => {
  const s = new Session()
  s.play().rain = 0.61
  s.play().hour = 22.2
  for (const [i, place] of lagosViews.entries()) {
    s.choose(0, i)
    assert.equal(s.place.id, place.id)
    assert.equal(s.current.rain, 0.61)
    assert.equal(s.current.hour, 22.2)
    s.choose(3)
    assert.equal(s.place.id, 'newyork')
    s.choose(0)
    assert.equal(s.place.id, place.id)
  }
})
test('late Lagos data never leaks between views, and repeat visits use the right cached reading', async (t) => {
  const calls = []
  t.mock.method(
    globalThis,
    'fetch',
    (url, { signal }) =>
      new Promise((resolve) =>
        calls.push({ url, signal, respond: (code) => resolve({ ok: true, json: async () => sample(code) }) }),
      ),
  )
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const s = new Session()
  const ikoyi = s.now()
  s.choose(0, 1)
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(calls[1].url, forecastURL(0, 1))
  calls[1].respond(63)
  await settle()
  calls[0].respond(0)
  await ikoyi
  assert.equal(s.current.label, 'Rain')
  s.choose(0, 4)
  calls[2].respond(95)
  await settle()
  assert.equal(s.current.label, 'Thunderstorm')
  s.choose(0, 1)
  assert.equal(s.mode, 'live')
  assert.equal(s.current.label, 'Rain')
  assert.equal(calls.length, 3)
})

test('wrong units, wrong timezone and stale, malformed or future readings cannot be live', () => {
  const current = sample(0)
  for (const bad of [
    { ...current, timezone: 'Europe/London' },
    { ...current, latitude: 9.07, longitude: 7.39 },
    { ...current, daily_units: { ...current.daily_units, sunrise: 'iso8601' } },
    { ...current, current_units: { ...current.current_units, wind_direction_10m: 'rad' } },
    { ...current, current_units: { ...current.current_units, temperature_2m: '°F' } },
    ...[
      { temperature_2m: null },
      { cloud_cover: 124 },
      { weather_code: 102 },
      { interval: 0 },
      { time: Date.now() / 1000 - 1501 },
      { time: Date.now() / 1000 + 300 },
    ].map((patch) => ({ ...current, current: { ...current.current, ...patch } })),
  ])
    assert.throws(() => parseForecast(0, bad))
  const rain = sample(65)
  rain.current.precipitation = 45
  assert(parseForecast(0, rain).rain < 0.79, 'heavy rain by itself does not add lightning')
  const clear = sample(0)
  clear.current.precipitation = 0.18
  assert.equal(
    parseForecast(0, clear).rain,
    0,
    'previous interval rain must not override current clear weather',
  )
})
test('automatic mode refreshes at the next interval, tracks play per city and discards expired samples', async (t) => {
  const current = Date.parse('2026-12-21T09:14:00Z')
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    count++
    const zone = new URL(url).searchParams.get('timezone')
    return { ok: true, json: async () => sample(1, zone, new Date()) }
  })
  const session = new Session()
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  t.mock.timers.enable({ apis: ['Date'], now: current })
  await session.start()
  assert.equal(session.mode, 'live')
  session.advance(0)
  assert.equal(count, 1)
  t.mock.timers.tick(85000)
  session.checkTime()
  await settle()
  assert.equal(count, 2)
  session.play().rain = 0.71
  assert.equal(session.mode, 'play')
  session.choose(1)
  await settle()
  assert.equal(session.mode, 'live')
  session.choose(0)
  assert.equal(session.mode, 'play')
  assert.equal(session.current.rain, 0.71)
  await session.now()
  assert.equal(session.mode, 'live')
  t.mock.timers.tick(3600000)
  session.checkTime()
  assert.equal(session.mode, 'loading')
  await settle()
  assert.equal(session.mode, 'live')
})
test('a transient service failure retries once, a cancelled request never retries', async (t) => {
  const clock = new Date('2026-12-21T09:04Z')
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: clock.getTime() })
  let count = 0
  t.mock.method(globalThis, 'fetch', async () => {
    count++
    if (count === 2) return { ok: true, status: 200, json: async () => sample(3, 'Africa/Lagos', clock) }
    return { ok: false, status: 503, headers: new Headers() }
  })
  const s = new Session()
  const loading = s.start()
  assert.equal(s.mode, 'loading')
  assert.equal(s.current.hour, localHour(0, clock))
  await new Promise((resolve) => setImmediate(resolve))
  t.mock.timers.tick(660)
  await loading
  assert.equal(s.mode, 'live')
  assert.equal(count, 2)
  const other = new Session()
  const late = other.start()
  await new Promise((resolve) => setImmediate(resolve))
  other.play()
  t.mock.timers.tick(720)
  await late
  assert.equal(other.mode, 'play')
  assert.equal(count, 3)
})
test('rate limited requests do not trigger the short retry', async (t) => {
  let count = 0
  t.mock.method(globalThis, 'fetch', async () => {
    count++
    return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '60' }) }
  })
  const s = new Session()
  await s.start()
  assert.equal(s.mode, 'offline')
  assert.equal(count, 1)
})
