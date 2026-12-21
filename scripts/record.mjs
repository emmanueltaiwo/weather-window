// A reproducible studio take from the built, standalone app. Every frame uses
// the same clock as the app's Web Audio graph. No desktop or mic is captured.
import { browser, appUrl } from './browser.mjs'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
const id = process.argv[2] || 'window'
const test = id === 'test' || id.startsWith('test-')
const tour = id === 'tour' || id.endsWith('-tour')
const live = id === 'live' || id.endsWith('-live')
const folder = resolve('.lab/' + (tour ? 'moving-tour' : live ? 'live' : 'feature'))
await mkdir(folder, { recursive: true })
const file = folder + '/' + id
const viewport = { width: 800, height: 800 }
// A hold extends only the cursor's path. The clock, WebGL and the audio
// graph keep advancing so the game can reach the save on the first attack.
const holds = tour
  ? [
      [1, 27],
      [366, 147],
      [464, 54],
      [730, 24],
      [1040, 30],
    ]
  : [
      [1, 27],
      [397, 51],
      [497, 48],
      [638, 36],
    ]
function timeline(i) {
  if (live) return i
  let u = i - intro
  for (const [at, length] of holds) if (u > at) u -= Math.min(u - at, length)
  return u
}
const fps = 60,
  intro = 150,
  total = test
    ? live
      ? 186
      : 171
    : live
      ? 888
      : intro + (tour ? 1092 : 1008) + holds.reduce((n, item) => n + item[1], 0),
  duration = total / fps,
  dpr = 1.8,
  side = 1440
const b = await browser()
const problems = []
try {
  const p = await b.newPage({ viewport, deviceScaleFactor: dpr, reducedMotion: 'no-preference' })
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('console', (c) => {
    if (c.type() === 'error') problems.push(c.text().slice(0, 140))
  })
  const cdp = await p.context().newCDPSession(p)
  await p.addInitScript(
    ({ length }) => {
      // The DOM event handler sees the exact same instant as the next presented frame.
      window.movieTime = 0
      const queue = new Map(),
        record = new WeakMap()
      let timer = 0
      window.requestAnimationFrame = (fn) => {
        queue.set(++timer, fn)
        return timer
      }
      window.cancelAnimationFrame = (id) => queue.delete(id)
      Object.defineProperty(performance, 'now', { value: () => window.movieTime })
      window.AudioContext = class {
        constructor() {
          const ctx = (window.mix = new OfflineAudioContext(2, Math.ceil(length * 48000), 48000))
          return new Proxy(ctx, {
            get(t, key) {
              if (key === 'currentTime') return window.movieTime * 0.001
              if (key === 'state') return 'running'
              const value = t[key]
              return typeof value === 'function' ? value.bind(t) : value
            },
          })
        }
      }
      const events = (window.inputs = [])
      for (const type of ['pointerdown', 'pointerup', 'pointermove', 'click']) {
        document.addEventListener(
          type,
          (e) => {
            if (!e.isTrusted) return
            const { clientX: x, clientY: y, button } = e
            const target = e.target.closest('button,[id]')
            events.push({
              sequence: events.length + 1,
              action: type,
              button,
              x,
              y,
              target: target?.id || target?.textContent,
              sourceMs: window.movieTime,
            })
            const arrow = document.querySelector('#pointer')
            if (!arrow) return
            if (type === 'pointerdown') arrow.classList.add('pressed')
            if (type === 'pointerup') arrow.classList.remove('pressed')
            arrow.style.left = x - 3 + 'px'
            arrow.style.top = y - 2 + 'px'
          },
          { capture: true },
        )
      }
      window.nextFrame = () => {
        const t = window.movieTime
        for (const [id, fn] of [...queue]) if (queue.delete(id)) fn(t)
        for (const anim of document.getAnimations()) {
          if (!record.has(anim)) {
            record.set(anim, t)
            anim.pause()
          }
          anim.currentTime = t - record.get(anim)
        }
        // Keep the recording cursor in the top layer while a native dialog is open.
        const dialog = document.querySelector('dialog[open]')
        const pointer = document.querySelector('#pointer')
        if (dialog && pointer && !pointer.matches(':popover-open')) {
          pointer.setAttribute('popover', 'manual')
          pointer.showPopover()
        }
        if (!dialog && pointer?.matches(':popover-open')) {
          pointer.hidePopover()
          pointer.removeAttribute('popover')
        }
        return [
          '#cities [aria-pressed=true]',
          '#clock',
          '#condition',
          '#fog-step',
          '#neighborhood:not([hidden]) span',
        ].map((s) => document.querySelector(s)?.textContent.trim())
      }
    },
    { length: duration + 0.2 },
  )
  const forecasts = []
  if (live)
    p.on('response', async (r) => {
      if (!r.url().startsWith('https://api.open-meteo.com/') || !r.ok()) return
      const data = await r.json()
      forecasts.push({ forecast: r.url(), current: data.current, zone: data.timezone })
    })
  await p.goto(appUrl + (live ? '#mushin' : '?mode=play'))
  await p.waitForFunction(() => document.body.dataset.ready === 'true', null, { polling: 40 })
  // For a live take we require a fresh, real response before recording.
  // Only the interaction films below opt in to the simulation.
  if (live) {
    await p.waitForFunction(
      () => {
        window.nextFrame()
        return document.querySelector('#now')?.dataset.mode === 'live'
      },
      null,
      { polling: 60, timeout: 12000 },
    )
  }
  const elements = await p.evaluate(async () => {
    await document.fonts.ready
    document.head.insertAdjacentHTML(
      'beforeend',
      '<style>#pointer{display:block;position:fixed;padding:0;margin:0;border:none;overflow:visible;background:none;left:-50px;top:-50px;z-index:99;pointer-events:none;width:24px;height:32px;filter:drop-shadow(1px 2px 1.3px #16130a89);transform-origin:3px 2px;transition:transform .075s ease-out}#pointer.pressed{transform:scale(.8)}</style>',
    )
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="pointer"><svg xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%" viewBox="0 0 26 34"><path d="M3 2.4 22.6 21.5 14.3 21.5 18.4 30.2 13.1 32.5 9.1 23.6 2.8 29.4Z" fill="#151514" stroke="white" stroke-width="2.12" stroke-linejoin="round"/></svg></div>',
    )
    return [
      '#glass',
      '#cities button:nth-child(2)',
      '#cities button:nth-child(3)',
      '#cities button:nth-child(4)',
      '#mug',
      '#choose-view',
    ].map((s) => {
      const b = document.querySelector(s).getBoundingClientRect()
      return { c: [b.x + b.width * 0.5, b.y + b.height * 0.5], x: b.x, y: b.y, w: b.width, h: b.height }
    })
  })
  const [g, tok, london, ny, mug, chooser] = elements
  const pt = (x, y) => [g.x + x * g.w, g.y + y * g.h]
  const output = spawn(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-vcodec',
      'png',
      '-i',
      'pipe:0',
      '-an',
      '-s',
      side + 'x' + side,
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-vf',
      'scale=out_color_matrix=bt709:in_range=full:out_range=tv',
      '-c:v',
      'libx264',
      '-threads',
      '6',
      '-preset',
      'fast',
      '-crf',
      '14',
      '-movflags',
      '+faststart',
      file + '-screen.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const finished = once(output, 'exit')
  const smooth = (u) => {
    u = Math.max(0, Math.min(1, u))
    return u * u * u * (10 + u * (-15 + 6 * u))
  }
  const tween = (a, b, u, bend = 0) => [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u - 4 * bend * u * (1 - u),
  ]
  const grab = pt(0.239, 0.579),
    end = pt(0.565, 0.582),
    pull = pt(0.531, 0.198),
    base = pt(0.54, 0.795)
  const ldn = london.c,
    manhattan = ny.c,
    tokyo = tok.c
  const coffee = [mug.c[0] - 4, mug.c[1] + 1],
    park = [746, 561],
    out = [759, 607]
  const start = pt(0.444, 0.78)
  const heart = (u) => {
    const v = -Math.PI + Math.PI * 2 * u
    return pt(
      0.508 + 0.216 * Math.sin(v) ** 3,
      0.519 - 0.0213 * (13 * Math.cos(v) - 5 * Math.cos(2 * v) - 2 * Math.cos(3 * v) - Math.cos(4 * v)),
    )
  }
  // Distinct pauses at sundown, at the strike and as each blind rises.
  // The building blinds take just under one second. The featured Lagos
  // view opens via the same native dialog a visitor gets on touch or mouse.
  const tile = [400, 350]
  const next = Array.from({ length: 4 }, () => [0, 0])
  const before = [
    [-intro, pt(0.326, 0.381)],
    [-145, pt(0.326, 0.381)],
    [-126, chooser.c, 12],
    [-112, chooser.c],
    [-70, tile, -4],
    [-55, tile],
    [-14, start, -26],
    [0, start],
  ]
  const aroundLagos = [
    [0, start],
    [3, start],
    [26, grab, 6],
    [32, grab],
    [144, end, -3],
    [159, end],
    [184, next[0], 8],
    [194, next[0]],
    [216, pt(0.77, 0.319), 4],
    [245, pt(0.77, 0.319)],
    [268, pt(0.72, 0.495), 3],
    [278, pt(0.72, 0.495)],
    [357, pt(0.394, 0.496), 2],
    [368, pt(0.394, 0.496)],
    [396, next[1], 16],
    [408, next[1]],
    [456, pull, -6],
    [472, pull],
    [519, base],
    [561, base],
    [597, next[2], 7],
    [611, next[2]],
    [652, pt(0.509, 0.79), -5],
    [667, pt(0.509, 0.79)],
    [715, pt(0.512, 0.205), 0],
    [738, pt(0.512, 0.205)],
    [767, next[3], 8],
    [779, next[3]],
    [814, pt(0.44, 0.553), -4],
    [836, pt(0.44, 0.553)],
    [866, pt(0.276, 0.461), 6],
    [881, pt(0.276, 0.461)],
    [980, pt(0.411, 0.463), -2],
    [989, pt(0.411, 0.463)],
    [1032, out, -7],
    [1091, out],
  ]
  const aroundWorld = [
    [0, start],
    [6, start],
    [32, grab, 21],
    [38, grab],
    [150, end, -4],
    [166, end],
    [194, pull, 2],
    [202, pull],
    [246, base, 0],
    [287, base],
    [325, ldn, -11],
    [338, ldn],
    [370, [578, 641], -22],
    [404, [578, 641]],
    [435, manhattan, 16],
    [446, manhattan],
    [475, [608, 630], -18],
    [515, [608, 630]],
    [552, tokyo, 23],
    [562, tokyo],
    [602, park, 12],
    [646, park],
    [679, coffee, 19],
    [693, coffee],
    [743, heart(0), 22],
    [750, heart(0)],
    [887, heart(1)],
    [895, heart(1)],
    [938, out, -13],
    [1007, out],
  ]
  const centre = async (selector) => {
    const r = await p.locator(selector).boundingBox()
    assert(r, 'Missing ' + selector)
    return [r.x + r.width / 2, r.y + r.height / 2]
  }
  const reading = live ? await centre('#now') : [0, 0]
  const dismiss = [612, 204],
    previous = live ? await centre('#next-view') : [0, 0],
    advance = [0, 0]
  const showWeather = [
    [0, pt(0.398, 0.443)],
    [25, pt(0.398, 0.443)],
    [69, reading, 17],
    [84, reading],
    [120, [633, 425], 4],
    [192, [633, 425]],
    [218, dismiss, 7],
    [231, dismiss],
    [271, previous, -9],
    [285, previous],
    [335, pt(0.22, 0.333), 19],
    [625, pt(0.22, 0.333)],
    [667, advance, 13],
    [684, advance],
    [730, park, 12],
    [849, park],
    [887, out],
  ]
  const track = live ? showWeather : [...before.slice(0, -1), ...(tour ? aroundLagos : aroundWorld)]
  const down = live
    ? [73, 221, 274, 671]
    : [
        -124,
        -67,
        ...(tour ? [30, 187, 274, 399, 468, 600, 664, 771, 877] : [36, 199, 329, 438, 555, 682, 749]),
      ]
  const up = live
    ? [79, 227, 280, 677]
    : [
        -118,
        -61,
        ...(tour ? [148, 193, 360, 405, 525, 606, 717, 777, 983] : [154, 251, 335, 444, 561, 688, 889]),
      ]
  function position(i) {
    if (!tour && !live && i >= 750 && i <= 887) {
      const f = (i - 750) / 137
      return heart(0.68 * f + 0.32 * smooth(f))
    }
    for (let j = 1; j < track.length; j++)
      if (i <= track[j][0]) {
        const [begin, a] = track[j - 1],
          [finish, b, bend] = track[j]
        let u = smooth((i - begin) / (finish - begin))
        // Linger through golden hour on the long, continuous first drag.
        if (begin === (tour ? 32 : 38)) {
          const x = (i - begin) / 112
          u = x < 0.55 ? 0.423 * smooth(x / 0.55) : 0.423 + 0.577 * smooth((x - 0.55) / 0.45)
        }
        return tween(a, b, u, bend)
      }
    return out
  }
  const move = (pos) => p.mouse.move(...pos)
  await move([8, 8])
  await p.mouse.down()
  await p.mouse.up()
  for (let i = 0; i < 12; i++)
    await p.evaluate(
      (k) => {
        window.movieTime = k
        window.nextFrame()
      },
      (i * 1000) / fps,
    )
  const states = []
  let last = '',
    prev = []
  for (let i = 0; i < total; i++) {
    await p.evaluate((t) => (window.movieTime = t), (i * 1000) / fps + 200)
    const at = timeline(i)
    if (live && at === 113) dismiss.splice(0, 2, ...(await centre('#close-report')))
    if (live && at === 589) advance.splice(0, 2, ...(await centre('#next-view')))
    // The center of the next arrow moves with the name's typeset width.
    const index = [145, 361, 555, 728].indexOf(at)
    if (at === -99 || (tour && index !== -1)) {
      const isTile = at === -99
      const selector = isTile ? '#gallery button:nth-child(2)' : '#next-view'
      const rect = await p.locator(selector).boundingBox()
      assert(rect, 'No visible target at frame ' + i)
      const target = isTile ? tile : next[index]
      target[0] = rect.x + rect.width * 0.5
      target[1] = rect.y + rect.height * (isTile ? 0.4 : 0.5)
    }
    const pos = position(at)
    if (prev[0] !== pos[0] || prev[1] !== pos[1]) await move(pos)
    if (down.includes(at)) await p.mouse.down()
    if (up.includes(at)) await p.mouse.up()
    prev = pos
    const state = await p.evaluate(() => window.nextFrame())
    if (live) {
      const reportOpen = await p.locator('#report').isVisible()
      const mode = await p.locator('#now').getAttribute('data-mode')
      state.push(mode, reportOpen, await p.locator('#temp').textContent())
      assert.notEqual(mode, 'offline')
      if ([0, 361, 771].includes(i)) {
        assert.equal(mode, 'live')
        assert.equal(state.at(-1), Math.round(forecasts.at(-1).current.temperature_2m) + '°')
      }
    }
    if (last !== state.join('|')) {
      states.push([i, ...state])
      last = state.join('|')
    }
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      optimizeForSpeed: true,
    })
    if (!output.stdin.write(Buffer.from(data, 'base64'))) await once(output.stdin, 'drain')
    if (i % 120 === 0) console.log(i, ...state)
  }
  output.stdin.end()
  const mix = await p.evaluate(async () => {
    const buffer = await window.mix.startRendering()
    const left = buffer.getChannelData(0),
      right = buffer.getChannelData(1)
    const stereo = new Float32Array(buffer.length * 2)
    for (let i = 0; i < left.length; i++) {
      stereo[2 * i] = left[i]
      stereo[2 * i + 1] = right[i]
    }
    const bytes = new Uint8Array(stereo.buffer)
    let s = ''
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
    return { sound: btoa(s), inputs: window.inputs }
  })
  await writeFile(file + '.f32', Buffer.from(mix.sound, 'base64').subarray(9600 * 2 * 4))
  const log = mix.inputs.map((e) => ({ ...e, sourceMs: e.sourceMs - 200 }))
  const metadata = {
    id,
    ...(live ? { forecasts } : {}),
    task: live
      ? 'See a current weather report in Mushin, watch the match at Ajegunle and switch to the Makoko lagoon.'
      : tour
        ? 'Switch from the Ikoyi bridge to Mushin, Ajegunle, Makoko, Oshodi and Tarkwa Bay with the same sky.'
        : 'Visit Mushin at dusk, call down a storm, visit London, New York and Tokyo and draw a heart on the misted window.',
    version: 'Weather Window 1.0.0',
    viewport,
    dpr,
    fps,
    duration,
    clock:
      'The DOM event journal is sampled on the presentation clock. Source milliseconds from the first captured frame, excluding 200 ms of warmup. CSS coordinates from the top-left, scaled by dpr. No repeated or dropped frames. Events affect the frame matching their timestamp.',
    states,
    problems,
    log,
  }
  await writeFile(file + '.json', JSON.stringify(metadata, null, 2))
  assert.equal((await finished)[0], 0)
  execFileSync(ffmpeg, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    file + '-screen.mp4',
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-i',
    file + '.f32',
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-c:v',
    'copy',
    '-af',
    'volume=5dB,afade=t=in:d=0.08,afade=t=out:d=0.33:st=' + (duration - 0.33),
    '-c:a',
    'aac',
    '-b:a',
    '224k',
    '-movflags',
    '+faststart',
    file + '.mp4',
  ])
  assert.deepEqual(problems, [])
  assert(
    states.some((r) => r[5] === 'Mushin'),
    'Mushin was not visible',
  )
  if (live) {
    assert(
      states.some((r) => r[7] === true),
      'Weather details did not open',
    )
    if (!test) {
      assert.deepEqual([...new Set(states.map((row) => row[5]))], ['Mushin', 'Ajegunle', 'Makoko'])
      assert.equal(forecasts.length, 3)
      assert.equal(states.at(-1)[6], 'live')
    }
  } else if (!test) {
    assert(states.some((r) => r[3] === 'Thunderstorm'))
    if (tour) {
      assert.deepEqual(
        [...new Set(states.map((row) => row[5]))],
        ['Ikoyi', 'Mushin', 'Ajegunle', 'Makoko', 'Oshodi', 'Tarkwa Bay'],
      )
      assert.equal(states.at(-1)[3], 'Partly cloudy')
    } else {
      assert.deepEqual([...new Set(states.map((row) => row[1]))], ['Lagos', 'London', 'New York', 'Tokyo'])
      assert(states.at(-1)[4] === 'Clear glass')
    }
  }
  console.log(file + '.mp4')
} finally {
  await b.close()
}
