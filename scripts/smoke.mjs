import assert from 'node:assert/strict'
import { browser, appUrl } from './browser.mjs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { sample } from '../tests/fixtures.mjs'
const b = await browser()
const problems = []
const requests = []
const urls = []
const scene = async (width, height, { touch = false, reduced = false, software = false } = {}) => {
  const p = await b.newPage({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('request', (r) => {
    if (r.url().startsWith('http')) urls.push(r.url())
  })
  if (software)
    await p.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : original.call(this, type, ...args)
      }
    })
  await p.goto(appUrl + '?mode=play')
  await p.waitForSelector('body[data-ready]')
  await p.waitForTimeout(120)
  return p
}
const bounding = async (p) => p.locator('#glass').boundingBox()
const point = (g, u, v) => [g.x + g.width * u, g.y + g.height * v]
const drag = async (p, from, to) => {
  const g = await bounding(p)
  await p.mouse.move(...point(g, ...from))
  await p.mouse.down()
  await p.mouse.move(...point(g, ...to), { steps: 8 })
  await p.mouse.up()
  await p.waitForTimeout(100)
}
const colorDiff = async (a, b) => {
  const values = await Promise.all(
    [a, b].map((buf) => sharp(buf).removeAlpha().resize(150, 110, { fit: 'fill' }).raw().toBuffer()),
  )
  return values[0].reduce((s, v, i) => s + Math.abs(v - values[1][i]), 0) / values[0].length
}
const snap = async (p) => p.screenshot({ clip: await bounding(p) })
const bounds = async (p) => {
  const test = await p.evaluate(() => {
    const invalid = []
    const nodes = document.querySelectorAll('#cities button,#audio,#help,#now,.hints button,#wood,#glass')
    for (const item of nodes) {
      const r = item.getBoundingClientRect()
      if (
        r.x < -0.5 ||
        r.y < -0.5 ||
        r.right > innerWidth + 0.5 ||
        r.bottom > innerHeight + 0.5 ||
        !r.width ||
        !r.height
      )
        invalid.push([item.id || item.innerText, r.x, r.y, r.right, r.bottom])
    }
    return [
      innerWidth,
      innerHeight,
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
      invalid,
    ]
  })
  assert.deepEqual(test[4], [], JSON.stringify(test))
  assert(test[2] <= test[0] && test[3] <= test[1] + 1, JSON.stringify(test))
}
try {
  const p = await scene(1240, 900)
  await bounds(p)
  const ready = await p.locator('#view').getAttribute('data-renderer')
  assert(['webgl', 'canvas'].includes(ready))
  console.log('Renderer:', ready)
  const sky = await snap(p)
  assert(sky.length > 30000, 'Opening scene is empty')
  assert.equal(await p.locator('#clock').textContent(), '4:42 PM')
  await drag(p, [0.2, 0.37], [0.586, 0.375])
  assert.equal(await p.locator('#clock').textContent(), '9:55 PM')
  const night = await snap(p)
  assert((await colorDiff(sky, night)) > 40, 'Changing time did not affect the landscape')
  await drag(p, [0.43, 0.21], [0.42, 0.84])
  assert.equal(await p.locator('#condition').textContent(), 'Thunderstorm')
  await p.waitForFunction(() => Number(document.documentElement.style.getPropertyValue('--flash')) > 0.04)
  await p.waitForTimeout(860)
  const storm = await snap(p)
  assert((await colorDiff(storm, night)) > 3, 'Rain did not affect the glass')
  await p.locator('#mug').click()
  await p.waitForTimeout(900)
  assert(await p.locator('.piece.fog').count())
  const wet = await snap(p)
  await drag(p, [0.2, 0.55], [0.81, 0.55])
  assert((await colorDiff(wet, await snap(p))) > 1, 'Writing did not clear the glass')
  await p.keyboard.press('f')
  await p.keyboard.press('2')
  await p.waitForSelector('#shade', { state: 'visible' })
  await p.waitForSelector('#shade', { state: 'hidden' })
  assert.match(await p.locator('#summary').innerText(), /^Tokyo, scene/)
  await p.locator('#latch').click()
  assert(await p.locator('.piece.quiet').count())
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.piece.quiet').count(), 0)
  await p.locator('#audio').click()
  assert.equal(await p.locator('#audio').getAttribute('aria-pressed'), 'false')
  await p.keyboard.press('s')
  assert.equal(await p.locator('#audio').getAttribute('aria-pressed'), 'true')
  await p.locator('#books').click()
  assert(await p.locator('#guide').isVisible())
  await p.selectOption('#units', 'f')
  await p.selectOption('#format', '24')
  await p.locator('#motion').check()
  await p.keyboard.press('Escape')
  assert.match(await p.locator('#temp').innerText(), /°F$/)
  assert.equal(await p.locator('#clock').innerText(), '19:21')
  await p.keyboard.press('1')
  await p.waitForTimeout(160)
  assert.equal(await p.locator('#condition').textContent(), 'Thunderstorm')
  await p.keyboard.press('ArrowUp')
  await p.waitForTimeout(120)
  assert.equal(await p.locator('#condition').textContent(), 'Thunderstorm')
  await p.keyboard.press('ArrowUp')
  await p.waitForTimeout(60)
  assert.equal(await p.locator('#condition').textContent(), 'Heavy rain')
  await p.locator('#help').click()
  await p.locator('#reset').click()
  await p.waitForTimeout(60)
  assert.equal(await p.locator('#clock').innerText(), '16:42')
  // Exercise the transition from a mipmapped wet pane to a dry, resized one.
  await p.setViewportSize({ width: 890, height: 790 })
  await p.waitForTimeout(170)
  const resized = await snap(p)
  const stats = await sharp(resized).stats()
  assert(stats.channels[0].mean > 52 && stats.channels[2].mean > 60, 'Pane lost its textures on resize')
  assert.deepEqual(urls, [], 'Simulation contacted a network service')
  console.log(
    'Time, rain, lightning, writing, blinds, scene memory, sound, units, reset and local operation passed.',
  )
  await p.route('https://api.open-meteo.com/**', async (route) => {
    const url = new URL(route.request().url())
    requests.push(url.searchParams.get('timezone'))
    if (requests.length === 1) return route.abort('failed')
    return route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      json: (() => {
        const data = sample(73, url.searchParams.get('timezone'))
        data.current.temperature_2m = 10
        return data
      })(),
    })
  })
  await p.locator('#now').click()
  await p.waitForSelector('#toast.on')
  await p.waitForSelector('#now[data-mode=offline]')
  assert.equal(await p.locator('#now span').textContent(), 'Go live')
  await p.locator('#now').click()
  await p.waitForSelector('#now[data-mode=live]')
  assert.equal(await p.locator('#temp').innerText(), '50°F')
  assert.equal(await p.locator('#condition').innerText(), 'Snow')
  assert(await p.locator('#source').isVisible())
  await p.locator('#now').click()
  assert(await p.locator('#report').isVisible())
  assert.match(await p.locator('#report-title').textContent(), /50.0°F/)
  await p.locator('#close-report').click()
  for (const i of [2, 3, 4]) {
    await p.keyboard.press(String(i))
    await p.waitForTimeout(130)
    await p.waitForSelector('#now[data-mode=live]')
  }
  assert.deepEqual(requests, [
    'Africa/Lagos',
    'Africa/Lagos',
    'Asia/Tokyo',
    'Europe/London',
    'America/New_York',
  ])
  await p.keyboard.press('ArrowLeft')
  await p.waitForTimeout(100)
  assert.equal(await p.locator('#now span').textContent(), 'Go live')
  assert(!(await p.locator('#source').isVisible()))
  await p.close()
  console.log(
    'Confirmed failure recovery, optional live weather in four time zones, snow and return to play.',
  )

  for (const [width, height] of [
    [1920, 1080],
    [1440, 810],
    [1024, 768],
    [800, 800],
    [768, 1024],
    [412, 915],
    [375, 667],
    [360, 640],
    [320, 568],
    [667, 375],
    [568, 320],
    [1080, 480],
  ]) {
    const page = await scene(width, height, { touch: width < 500 || height < 500, software: true })
    await bounds(page)
    await page.close()
  }
  const phone = await scene(390, 844, { touch: true, reduced: true })
  const dev = await phone.context().newCDPSession(phone)
  const touchDrag = async (from, to) => {
    const g = await bounding(phone)
    const [x0, y0] = point(g, ...from),
      [x1, y1] = point(g, ...to)
    for (let i = 0; i <= 13; i++) {
      await dev.send('Input.dispatchTouchEvent', {
        type: !i ? 'touchStart' : i === 13 ? 'touchEnd' : 'touchMove',
        touchPoints: i === 13 ? [] : [{ x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * i) / 12 }],
      })
    }
    await phone.waitForTimeout(120)
  }
  await touchDrag([0.22, 0.5], [0.61, 0.5])
  assert.notEqual(await phone.locator('#clock').innerText(), '4:42 PM')
  await touchDrag([0.54, 0.18], [0.55, 0.85])
  assert.equal(await phone.locator('#condition').innerText(), 'Thunderstorm')
  await phone.waitForTimeout(600)
  assert.equal(
    await phone.evaluate(() => Number(document.documentElement.style.getPropertyValue('--flash'))),
    0,
  )
  await phone.locator('#cities button').nth(1).tap()
  await phone.waitForTimeout(80)
  assert.match(await phone.locator('#summary').innerText(), /^Tokyo, scene/)
  await phone.locator('#mug').tap()
  await phone.waitForTimeout(110)
  const fog = await snap(phone)
  await touchDrag([0.15, 0.6], [0.86, 0.62])
  assert((await colorDiff(fog, await snap(phone))) > 1)
  await phone.locator('#help').tap()
  await phone.locator('#reset').tap()
  await phone.waitForTimeout(100)
  assert.match(await phone.locator('#summary').innerText(), /^Lagos, scene/)
  await phone.close()
  console.log('Phone touch gestures, reduced motion, dialog, reset and 12 responsive screen sizes passed.')
  const lagos = await scene(1024, 900, { reduced: true })
  const places = ['Ikoyi', 'Mushin', 'Ajegunle', 'Makoko', 'Oshodi', 'Tarkwa Bay']
  const selected = async (p, name) => {
    await p.waitForFunction(
      (want) => document.querySelector('#choose-view span').textContent === want,
      name,
      { timeout: 3000 },
    )
    assert.match(await p.locator('#summary').textContent(), new RegExp(name))
    assert(p.url().endsWith('#' + name.toLowerCase().replaceAll(' ', '-')))
  }
  await lagos.keyboard.press('v')
  await lagos.waitForSelector('#views[open]')
  assert.deepEqual(await lagos.locator('#gallery strong').allTextContents(), places)
  await lagos.locator('#gallery button').nth(1).click()
  await selected(lagos, 'Mushin')
  const street = await snap(lagos)
  await lagos.locator('#next-view').click()
  await selected(lagos, 'Ajegunle')
  assert((await colorDiff(street, await snap(lagos))) > 14, 'The street did not change')
  await drag(lagos, [0.21, 0.44], [0.57, 0.44])
  await drag(lagos, [0.48, 0.25], [0.48, 0.82])
  const at = await lagos.locator('#clock').innerText()
  await lagos.locator('#mug').click()
  for (const name of [...places.slice(3), places[0]]) {
    await lagos.keyboard.press(']')
    await selected(lagos, name)
    assert.equal(await lagos.locator('#clock').innerText(), at)
    assert.equal(await lagos.locator('#condition').innerText(), 'Thunderstorm')
    assert.equal(await lagos.locator('#fog-step').getAttribute('aria-pressed'), 'true')
  }
  await lagos.keyboard.press('[')
  await selected(lagos, 'Tarkwa Bay')
  await lagos.keyboard.press('3')
  await lagos.waitForSelector('#neighborhood', { state: 'hidden' })
  await lagos.keyboard.press('1')
  await lagos.waitForSelector('#neighborhood', { state: 'visible' })
  await selected(lagos, 'Tarkwa Bay')
  await lagos.reload()
  await lagos.waitForSelector('body[data-ready]')
  await selected(lagos, 'Tarkwa Bay')
  await lagos.locator('#help').click()
  await lagos.locator('#reset').click()
  await selected(lagos, 'Ikoyi')
  await lagos.close()
  const mini = await scene(320, 568, { touch: true, reduced: true, software: true })
  for (const [i, name] of places.entries()) {
    await mini.locator(i === 0 ? '#cities button:first-child' : '#choose-view').tap()
    await mini.waitForSelector('#views[open]')
    assert.equal(await mini.locator('#views').evaluate((el) => el.scrollWidth > el.clientWidth), false)
    await mini.locator('#gallery button').nth(i).tap()
    if (i !== 0) await selected(mini, name)
    assert.equal(await mini.locator('#views').isVisible(), false)
    const [temp, chip, clock] = await Promise.all(
      ['#temp', '#neighborhood', '#clock'].map((sel) => mini.locator(sel).boundingBox()),
    )
    assert(
      temp.x + temp.width < chip.x && chip.x + chip.width < clock.x,
      'Location overlaps readings at phone width',
    )
  }
  await mini.close()
  console.log(
    'Six Lagos scenes, gallery, URL restore, cycling, phone touch, weather and fog continuity passed.',
  )
  const lite = await scene(831, 855, { software: true, reduced: true })
  assert.equal(await lite.locator('#view').getAttribute('data-renderer'), 'canvas')
  const sun = await snap(lite)
  await drag(lite, [0.2, 0.5], [0.6, 0.5])
  assert((await colorDiff(sun, await snap(lite))) > 30)
  await lite.locator('#mug').click()
  await lite.waitForTimeout(90)
  const dim = await snap(lite)
  await drag(lite, [0.4, 0.22], [0.6, 0.83])
  assert((await colorDiff(dim, await snap(lite))) > 0.5)
  await lite.close()
  assert.deepEqual(problems, [])
  console.log('Canvas fallback, controls and wipe passed.', resolve('dist/WeatherWindow.html'))
} finally {
  await b.close()
}
