import './style.css'
import { decorate, Steam } from './ambience'
import { cityImages, hosted, loadImage } from './assets'
import { Places, closeOnBackdrop, rememberView } from './places'
import { wireReport, updateReport } from './report'
import {
  cities,
  locationAt,
  viewFromHash,
  condition,
  displayClock,
  temperature,
  clamp,
  wrap,
  phase,
  lerp,
  smooth,
} from './weather'
import { createRenderer, fitCanvas } from './renderer'
import { Room } from './joinery'
import { Sound } from './sound'
import { Blind } from './blind'
import { Session } from './session'
import { Ruler, soundOn, soundOff, weatherIcon, type Scrub } from './instruments'

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const glass = $('#glass'),
  piece = $('.piece'),
  canvas = $<HTMLCanvasElement>('#view')
const nowButton = $('#now'),
  nav = $('#cities'),
  audio = $('#audio')
const panel = $<HTMLDialogElement>('#guide')
const tempUnit = $<HTMLSelectElement>('#units'),
  clockFormat = $<HTMLSelectElement>('#format')
const media = matchMedia('(prefers-reduced-motion: reduce)')
const motion = $<HTMLInputElement>('#motion')
const session = new Session(),
  sound = new Sound()
const ruler = new Ruler($('#ruler')),
  blind = new Blind($('#shade')),
  steam = new Steam($('#steam'))
const roomPhoto = hosted ? loadImage('room', true, 'high').catch(() => loadImage('room')) : loadImage('room')
const entry = viewFromHash(location.hash)
if (entry) session.choose(entry.city, entry.area)
const preview = new URLSearchParams(location.search).get('mode') === 'play'
const report = wireReport(session)
const initial = cityImages(session.city, session.area)
decorate()
const view = createRenderer(canvas)
const [wood, scene] = await Promise.all([roomPhoto, initial])
const room = new Room($('#wood'), wood)
view.use(scene)
view.air.onThunder = () => sound.play?.thunder()
view.actors.onKick = (v) => sound.play?.kick(v)

let reduce = media.matches
motion.checked = reduce
const setMotion = (on: boolean) => {
  motion.checked = reduce = on
  document.body.classList.toggle('reduce', on)
}
setMotion(reduce)
motion.onchange = () => setMotion(motion.checked)
media.addEventListener('change', (e) => setMotion(e.matches))
let time = 0,
  clock = 0,
  fog = 0,
  fogging = false,
  fogUntil = 0
let selected = session.city,
  selection = 0,
  toastUntil = 0,
  hidden = false
let lastReading = '',
  lastSummary = '',
  last = performance.now()
const eye = [0, 0],
  aim = [0, 0]
const alert = $('#toast')
function toast(s: string, duration = 2.6) {
  alert.textContent = s
  alert.classList.add('on')
  toastUntil = time + duration
}
function quiet() {
  alert.classList.remove('on')
  toastUntil = 0
}
session.transient = toast
if (!preview) void session.start()
window.addEventListener('online', () => {
  if (session.wantsLive && !session.pending) void session.now(true)
})

function onSound() {
  audio.setAttribute('aria-pressed', String(sound.enabled))
  audio.title = sound.enabled ? 'Mute sound (S)' : 'Enable sound (S)'
  $('#audio svg').innerHTML = sound.enabled ? soundOn : soundOff
}
audio.onclick = () => {
  sound.toggle()
  onSound()
}
onSound()
document.addEventListener(
  'pointerdown',
  (e) => {
    if (!audio.contains(e.target as Node)) sound.unlock()
  },
  { capture: true },
)
document.addEventListener('visibilitychange', () => {
  last = performance.now()
  sound.visibility()
  if (!document.hidden) session.checkTime()
})

function readings() {
  const w = session.current,
    live = session.mode === 'live'
  const c = condition(w),
    temp = temperature(session.city, w, tempUnit.value === 'f')
  const checking = session.mode === 'loading'
  const local = displayClock(w.hour, clockFormat.value === '24')
  const key = [
    temp,
    tempUnit.value,
    session.mode,
    session.pending,
    local,
    c,
    session.place.id,
    phase(w).day > 0.45,
    w.observation?.at,
    w.observation?.humidity,
    w.wind,
    w.windDirection,
    w.cloud,
    w.temperature,
  ].join('/')
  if (key === lastReading) return
  lastReading = key
  const degrees = temp + '°' + (tempUnit.value === 'f' ? 'F' : '')
  $('#temp').textContent = checking ? '–°' : degrees
  $('#temp').classList.toggle('long', degrees.length >= 5)
  $('#clock').textContent = local
  $('#condition').textContent = checking ? 'Checking weather' : c
  $('.wx-icon').innerHTML = checking ? '' : weatherIcon(w)
  $('.wx-icon').toggleAttribute('hidden', checking)
  updateReport(session, tempUnit.value === 'f', clockFormat.value === '24')
  $('#mode-note').hidden = live || checking
  $('#mode-note').textContent = session.unavailable ? 'Offline · Simulated' : 'Simulated'
  $('#source').hidden = !live
  nowButton.dataset.mode = session.mode
  nowButton.setAttribute('aria-pressed', String(live))
  nowButton.setAttribute('aria-busy', String(session.pending))
  if (live) nowButton.setAttribute('aria-haspopup', 'dialog')
  else nowButton.removeAttribute('aria-haspopup')
  nowButton.setAttribute(
    'aria-label',
    live
      ? 'View local weather details and reading time'
      : session.pending
        ? 'Cancel current weather request'
        : 'Show local time and current weather',
  )
  nowButton.title = live
    ? 'View local weather details and reading time'
    : 'Show current conditions in ' + session.place.name
  $('#now span').textContent = live ? 'Live' : session.pending ? 'Checking' : 'Go live'
  const summary =
    cities[session.city].name +
    ', ' +
    (live ? 'current conditions' : 'scene') +
    (session.city === 0 ? ', ' + session.place.name : '') +
    ', ' +
    temp +
    '°' +
    tempUnit.value.toUpperCase() +
    ', ' +
    c +
    ', ' +
    local
  if (summary !== lastSummary && !drag) {
    lastSummary = summary
    $('#summary').textContent = checking ? 'Checking weather for ' + session.place.name : summary
  }
}
function fogMode(on: boolean, feedback = true) {
  if (on && hidden) focusMode(false)
  fogging = on
  fogUntil = time + 26
  view.water.lift()
  if (on) {
    view.water.clearWriting()
    steam.breathe(clock)
    if (feedback) {
      sound.play?.breathe()
      toast('Drag to write on the glass', 1.12)
    }
  } else {
    if (feedback) sound.play?.click(0.5)
    quiet()
  }
  piece.classList.toggle('fog', on)
  $('#fog-step').setAttribute('aria-pressed', String(on))
  $('#fog-step span').textContent = on ? 'Clear glass' : 'Fog glass'
  $('#mug').setAttribute('aria-label', on ? 'Clear condensation' : 'Fog the glass with steam')
  $('#mug').title = on ? 'Clear glass (F)' : 'Fog the glass (F)'
}
function focusMode(on: boolean) {
  hidden = on
  piece.classList.toggle('quiet', on)
  $('#latch').setAttribute('aria-pressed', String(on))
  $('#latch').title = on ? 'Show weather readings (H)' : 'Hide weather readings (H)'
  $('#latch').setAttribute('aria-label', on ? 'Show weather readings' : 'Hide weather readings')
  nowButton.toggleAttribute('inert', on)
  $('#source').toggleAttribute('inert', on)
  $('#neighborhood').toggleAttribute('inert', on)
}
$('#mug').onclick = $('#fog-step').onclick = () => {
  if (!blind.active) fogMode(!fogging)
}
$('#latch').onclick = () => {
  sound.play?.click()
  focusMode(!hidden)
}
nowButton.onclick = () => {
  if (blind.active) return
  quiet()
  sound.play?.click(0.6)
  if (session.live) report.showModal()
  else if (session.pending) session.stop()
  else void session.now(true)
}
$('#help').onclick = $('#books').onclick = () => {
  sound.play?.click(0.73)
  panel.showModal()
}
$('#close').onclick = () => panel.close()
closeOnBackdrop(panel)
const places = new Places(
  (area) => void selectCity(0, area),
  () => {
    endDrag()
    sound.play?.click(0.7)
  },
)
places.update(session.city, session.area)
window.addEventListener('hashchange', () => {
  const target = viewFromHash(location.hash)
  if (target) {
    places.panel.close()
    void selectCity(target.city, target.city === 0 ? target.area : session.area)
  }
})
$('#reset').onclick = () => {
  session.reset()
  fogMode(false, false)
  focusMode(false)
  view.water.reset()
  view.air.reset()
  panel.close()
  if (!preview && session.city === 0 && session.area === 0) void session.now()
  void selectCity(0, 0)
}
function showSelection() {
  Array.from(nav.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === selected)))
}
let former = phase(session.current)
async function selectCity(i: number, area = session.area) {
  const token = ++selection
  quiet()
  selected = i
  showSelection()
  if (i === session.city && area === session.area && !blind.active) {
    sound.play?.click(0.53)
    return
  }
  const opening = window.setTimeout(() => {
    if (token === selection) toast('Opening ' + locationAt(i, area).name + '…', 20)
  }, 450)
  try {
    const photos = await cityImages(i, area)
    if (token !== selection) return
    endDrag()
    ruler.hide()
    quiet()
    if (!blind.active || time - blind.elapsed > 0.38) former = phase(session.current)
    if (reduce) sound.play?.click()
    else sound.play?.city(i)
    blind.close(time, () => {
      const sameGlass = session.city === 0 && i === 0
      if (!sameGlass) {
        fogMode(false, false)
        fog = 0
      }
      view.use(photos, sameGlass)
      session.choose(i, area)
      places.update(i, area)
      rememberView(i, area)
    })
  } catch {
    if (token !== selection) return
    selected = session.city
    showSelection()
    toast('Couldn’t load this view. Try again.')
  } finally {
    window.clearTimeout(opening)
  }
}
cities.forEach((c, i) => {
  const b = document.createElement('button')
  b.textContent = c.name
  b.title = c.name + ' (' + (i + 1) + ')'
  if (i === 0) b.title = 'Lagos (1) · Tap again to explore six views'
  b.onclick = () => {
    if (i === 0 && session.city === 0 && selected === 0 && !blind.active) places.open()
    else void selectCity(i)
  }
  nav.appendChild(b)
})
showSelection()

function stepTime() {
  if (blind.active) return
  const w = session.current
  const next = [w.rise - 0.36, (w.rise + w.set) * 0.5, w.set - 0.41, w.set + 1.59, w.rise + 23.64].find(
    (h) => h > w.hour + 0.1,
  )!
  session.to({ hour: next }, time, reduce ? 0 : 1.15)
  if (!reduce) ruler.show('time', time, 1.38)
  sound.play?.click(0.68)
}
function stepRain() {
  if (blind.active) return
  const w = session.current
  const next = w.rain < 0.22 ? 0.365 : w.rain < 0.78 ? 1 : 0
  session.to({ rain: next }, time, reduce ? 0 : 0.52)
  if (!reduce) ruler.show('rain', time, 0.99)
  sound.play?.click(0.68)
}
$('#time-step').onclick = stepTime
$('#rain-step').onclick = stepRain

type Drag = { id: number; x: number; y: number; h: number; r: number; mode?: Scrub; rect: DOMRect }
let drag: Drag | undefined
let strokeTime = 0,
  strokeX = 0,
  strokeY = 0
function draw(e: PointerEvent, b: DOMRect) {
  const x = (e.clientX - b.left) / b.width,
    y = (e.clientY - b.top) / b.height
  fogUntil = time + 26
  view.water.wipe(x, y, true)
  const speed = Math.hypot(strokeX - x, strokeY - y) / Math.max(0.016, time - strokeTime)
  if (time - strokeTime < 0.18) sound.play?.wipe(speed)
  strokeTime = time
  strokeX = x
  strokeY = y
}
function endDrag() {
  if (!drag) return
  if (glass.hasPointerCapture(drag.id)) glass.releasePointerCapture(drag.id)
  view.water.lift()
  drag = undefined
  lastReading = ''
  piece.removeAttribute('data-scrub')
}
glass.onpointerdown = (e) => {
  if (
    !e.isPrimary ||
    e.button !== 0 ||
    blind.active ||
    (e.target as Element).closest('button,a,#neighborhood')
  )
    return
  e.preventDefault()
  glass.setPointerCapture(e.pointerId)
  const b = glass.getBoundingClientRect()
  const w = session.current
  view.air.track((e.clientX - b.left) / b.width)
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, h: w.hour, r: w.rain, rect: b }
  if (fogging) {
    drag.mode = 'draw'
    quiet()
    view.water.lift()
    draw(e, b)
  }
}
glass.onpointermove = (e) => {
  if (!e.isPrimary || blind.active) return
  const b = drag?.rect ?? glass.getBoundingClientRect()
  if (!drag) {
    if (e.pointerType === 'mouse') {
      const x = clamp((e.clientX - b.left) / b.width),
        y = clamp((e.clientY - b.top) / b.height)
      aim[0] = (0.5 - x) * 0.018
      aim[1] = (0.5 - y) * 0.011
      if (!fogging && session.current.rain > 0.1) view.water.wipe(x, y, false)
    }
    return
  }
  if (e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!drag.mode) {
    if (Math.hypot(dx, dy) < 4) return
    drag.mode = Math.abs(dx) > Math.abs(dy) ? 'time' : 'rain'
    piece.dataset.scrub = drag.mode
    session.play()
    quiet()
  }
  const w = session.current
  if (drag.mode === 'draw') {
    draw(e, b)
    return
  }
  if (drag.mode === 'time') {
    const hour = wrap(drag.h + (dx / b.width) * 13.5)
    if (Math.floor(w.hour * 2) !== Math.floor(hour * 2)) sound.play?.scrub()
    w.hour = hour
  } else {
    const rain = clamp(drag.r + (dy / b.height) * 1.85)
    if (Math.floor(rain * 6) !== Math.floor(w.rain * 6)) sound.play?.scrub()
    w.rain = rain < 0.03 ? 0 : rain
    w.snow = w.mist = 0
    if (w.rain === 0) w.cloud = Math.min(0.32, w.cloud)
  }
  ruler.show(drag.mode, time, 0.63)
}
glass.onpointerup =
  glass.onpointercancel =
  glass.onlostpointercapture =
    (e) => {
      if (drag?.id === e.pointerId) endDrag()
    }
glass.onpointerenter = () => {
  if (fogging && alert.textContent === 'Drag to write on the glass') quiet()
}
glass.onpointerleave = () => {
  if (!drag) view.water.lift()
  aim[0] = 0
  aim[1] = 0
}
glass.oncontextmenu = (e) => {
  if (!(e.target as Element).closest('a')) e.preventDefault()
}

document.addEventListener('keydown', (e) => {
  if (panel.open || report.open || places.panel.open || e.ctrlKey || e.altKey || e.metaKey) return
  const key = e.key.toLowerCase()
  if (e.repeat && !key.startsWith('arrow')) return
  const arrows = ['arrowright', 'arrowleft', 'arrowup', 'arrowdown']
  if (arrows.includes(key)) {
    e.preventDefault()
    if (blind.active) return
    sound.unlock()
    const w = session.play()
    const vertical = arrows.indexOf(key) > 1
    if (vertical) {
      w.rain = clamp(w.rain + (key === 'arrowup' ? -0.2 : 0.2))
      w.snow = w.mist = 0
      if (!w.rain) w.cloud = Math.min(0.32, w.cloud)
    } else w.hour = wrap(w.hour + (key === 'arrowright' ? 0.5 : -0.5))
    ruler.show(vertical ? 'rain' : 'time', time, 0.82)
    sound.play?.scrub()
  } else if (/^[1-4]$/.test(key)) {
    sound.unlock()
    void selectCity(+key - 1)
  } else if (session.city === 0 && ['v', '[', ']'].includes(key) && !blind.active) {
    e.preventDefault()
    sound.unlock()
    if (key === 'v') places.open()
    else $(key === '[' ? '#prev-view' : '#next-view').click()
  } else if (key === 'escape') {
    if (fogging) fogMode(false)
    else if (hidden) focusMode(false)
    else if (session.wantsLive) session.stop()
  } else {
    const targets: Record<string, string> = {
      f: '#fog-step',
      h: '#latch',
      s: '#audio',
      r: '#rain-step',
      n: '#now',
      '?': '#help',
    }
    if (targets[key]) {
      e.preventDefault()
      if (key !== 's') sound.unlock()
      $(targets[key]).click()
    }
  }
})

function resize() {
  fitCanvas(view.canvas)
  room.resize()
}
new ResizeObserver(resize).observe(glass)
resize()
function tick(now: number) {
  const elapsed = clamp((now - last) * 0.001, 0, 0.25)
  const dt = Math.min(elapsed, 0.05)
  last = now
  time += elapsed
  if (!reduce) clock += Math.min(0.1, elapsed)
  if (toastUntil && time >= toastUntil) quiet()
  if (fogging && time >= fogUntil) fogMode(false, false)
  for (let i = 0; i < 2; i++) eye[i] = reduce ? 0 : lerp(eye[i], aim[i], 1 - Math.exp(-dt * 4.1))
  const targetFog = fogging ? 1 : 0
  fog = reduce ? targetFog : lerp(fog, targetFog, 1 - Math.exp(-dt * 6.4))
  if (Math.abs(fog - targetFog) < 0.003) fog = targetFog
  session.advance(time)
  const progress = reduce ? 1 : smooth(0.29, 0.755, time - blind.elapsed)
  blind.update(time, phase(session.current).day, reduce)
  const w = session.current,
    state = phase(w)
  view.air.update(clock, w.rain >= 0.79, reduce)
  const flash = view.air.flash
  view.draw({ reduce, city: session.city, area: session.area, weather: w, time: clock, dt, flash, fog, eye })
  const incident = { ...state }
  if (blind.active)
    for (const key of ['day', 'night', 'storm', 'sunset'] as const)
      incident[key] = lerp(former[key], state[key], progress)
  room.light(incident, flash)
  steam.draw(clock, incident.day)
  ruler.draw(w, time, clockFormat.value === '24')
  sound.play?.mix(state.day, w.rain, session.city, session.place.id)
  readings()
  requestAnimationFrame(tick)
}
document.body.dataset.ready = 'true'
requestAnimationFrame(tick)
if (!hosted) for (const i of [1, 2, 3]) void cityImages(i).catch(() => {})
