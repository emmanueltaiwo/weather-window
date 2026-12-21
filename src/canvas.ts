import { clamp, phase, random } from './weather'
import type { Textures } from './assets'
import type { Frame } from './renderer'
import { newCanvas } from './renderer'
import type { Water } from './water'

// Canvas 2D keeps the same timeline, city lighting, weather, controls, sound,
// drop physics and writing surface available when GPU rendering is disabled.
export class CanvasView {
  private ctx: CanvasRenderingContext2D
  private cloud = newCanvas(1280, 640)
  private diffusion = newCanvas()
  private beads = newCanvas()
  private images?: Textures
  constructor(canvas: HTMLCanvasElement) {
    const c = (this.ctx = canvas.getContext('2d', { alpha: false })!)
    c.imageSmoothingQuality = 'high'
    const b = this.cloud.getContext('2d')!,
      n = random(971)
    for (let l = 0; l < 42; l++) {
      const cx = n() * 1280,
        cy = 70 + n() * 465
      for (let i = 0; i < 60; i++) {
        const x = cx + n() * 212 - 106,
          y = cy + n() * 68 - 34,
          r = 7 + n() * 49
        const g = b.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, '#ffffff65')
        g.addColorStop(0.56, '#ffffff2b')
        g.addColorStop(1, '#ffffff00')
        b.fillStyle = g
        b.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }
  }
  use(images: Textures) {
    this.images = images
  }
  draw(
    f: Frame,
    water: Water,
    air: HTMLCanvasElement,
    scaleX: number,
    horizon: number,
    actors: HTMLCanvasElement,
  ) {
    const { weather: state, time, eye, flash, fog } = f
    const { cloud, rain, snow } = state
    const { day, night, sunset, storm, angle, altitude } = phase(state)
    const photos = this.images
    if (!photos) return
    const c = this.ctx,
      w = c.canvas.width,
      h = c.canvas.height
    const rng = random(3141)
    c.save()
    const fill = (paint: string | CanvasGradient, alpha = 1) => {
      c.fillStyle = paint
      c.globalAlpha = clamp(alpha)
      c.fillRect(0, 0, w, h)
      c.globalAlpha = 1
    }
    const gradient = (a: string, b: string) => {
      const grad = c.createLinearGradient(0, 0, 0, h * horizon)
      grad.addColorStop(0, a)
      grad.addColorStop(1, b)
      return grad
    }
    fill(gradient('#071033', '#35567f'))
    fill(gradient('#1974ca', '#e0f4ff'), day)
    fill(gradient('#57438f', '#ffaf5c'), sunset)
    if (night > 0.1) {
      c.fillStyle = '#fff'
      for (let i = 0; i < 270; i++) {
        c.globalAlpha = rng() * night * 0.84
        c.fillRect(rng() * w, rng() * h * horizon, 1.2, 1.2)
      }
    }
    const x = (0.52 - 0.304 * Math.cos(angle * Math.PI) * (altitude < 0 ? -1 : 1) + eye[0]) * w
    const y = (horizon - Math.abs(altitude) ** 0.69 * (horizon - 0.115) + eye[1]) * h
    const glow = c.createRadialGradient(x, y, 0, x, y, h * 0.41)
    glow.addColorStop(0, day > 0.5 ? '#ffe29eeb' : '#cfe9ffb5')
    glow.addColorStop(1, '#f6dfd200')
    const disk = 1 - clamp((cloud - 0.67) / 0.3)
    fill(glow, 0.87 * disk)
    c.globalAlpha = disk
    c.fillStyle = day > 0.5 ? '#ffffed' : '#e4f6ff'
    c.beginPath()
    c.arc(x, y, h * 0.035, 0, Math.PI * 2)
    c.fill()
    const crosswind = state.windDirection === undefined ? 1 : Math.sin((state.windDirection * Math.PI) / 180)
    const speed = Math.min(4, 0.48 + state.wind / 14)
    const drift = f.city * 0.36 + time * 0.0045 * speed * crosswind
    const offset = w * (Math.ceil(drift) - drift)
    c.globalAlpha = (0.24 + 0.66 * day) * clamp(cloud * 2.03)
    c.drawImage(this.cloud, offset, 0, w, h * horizon)
    c.drawImage(this.cloud, offset - w, 0, w, h * horizon)
    c.globalAlpha = 1
    fill(day > 0.5 ? '#3b5876' : '#0a1836', storm * 0.71)
    fill('#dcf2ff', flash * 0.67)
    c.drawImage(air, 0, 0, w, h)
    const cw = w / scaleX,
      ch = cw / 1.5
    c.translate(w / 2 + eye[0] * 0.48 * w, h + eye[1] * 0.48 * h)
    c.drawImage(photos.day, -cw / 2, -ch, cw, ch)
    c.globalAlpha = night
    c.drawImage(photos.night, -cw / 2, -ch, cw, ch)
    c.globalAlpha = 1
    if (night > 0.02) c.filter = 'brightness(' + (1 - 0.48 * night) + ')'
    c.drawImage(actors, -cw / 2, -ch * 0.6875, cw, ch * 0.6875)
    c.restore()
    fill('#304967', storm * 0.4)
    fill('#ffc486', sunset * 0.15)
    fill('#d6e8fa', flash * 0.32 + state.mist * 0.5)
    if (rain || snow) {
      c.strokeStyle = '#d2eaff7c'
      c.fillStyle = '#ffffffe1'
      c.beginPath()
      for (let k = 0; k < 450 * (rain + snow); k++) {
        const s = rng(),
          v = (rng() + time * (snow ? 0.1 : 1.21) * (0.5 + s)) % 1
        const x = ((rng() + 1 - (0.052 + 0.045 * speed) * crosswind * v) % 1) * w,
          y = v * h
        if (snow) c.fillRect(x, y, 2 + s, 2 + s)
        else {
          c.moveTo(x, y)
          c.lineTo(x - h * (0.001 + 0.001 * speed) * crosswind, y + h * 0.023)
        }
      }
      c.stroke()
    }
    if (fog > 0.001) {
      const d = this.diffusion
      if (d.width !== w || d.height !== h) {
        d.width = w
        d.height = h
      }
      const b = d.getContext('2d')!
      b.globalCompositeOperation = 'source-over'
      b.clearRect(0, 0, w, h)
      b.filter = 'blur(' + Math.max(4, h * 0.014) + 'px)'
      b.drawImage(c.canvas, 0, 0)
      b.filter = 'none'
      b.fillStyle = day > 0.5 ? '#eefaff94' : '#8da8c69e'
      b.fillRect(0, 0, w, h)
      b.globalCompositeOperation = 'destination-out'
      b.drawImage(water.paths.canvas, 0, 0, w, h)
      c.globalAlpha = fog
      c.drawImage(d, 0, 0)
      c.globalAlpha = 1
    }
    if (water.active) {
      const a = this.beads
      if (a.width !== w || a.height !== h) {
        a.width = w
        a.height = h
      }
      const b = a.getContext('2d')!
      b.globalCompositeOperation = 'source-over'
      b.clearRect(0, 0, w, h)
      b.drawImage(water.drops.canvas, 0, 0, w, h)
      b.globalCompositeOperation = 'source-in'
      b.fillStyle = '#0e233998'
      b.fillRect(0, 0, w, h)
      c.drawImage(a, 0, 0)
      b.fillStyle = '#ffffff83'
      b.fillRect(0, 0, w, h)
      c.drawImage(a, 0, h * 0.002)
    }
  }
}
