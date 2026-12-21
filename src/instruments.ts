import { clamp, displayClock, phase, type Weather } from './weather'
import { fitCanvas } from './renderer'

export const soundOn =
  '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" stroke-width="1.4"/><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9.2 9.2 0 0 1 0 13"/>'
export const soundOff =
  '<path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" stroke-width="1.4"/><path d="m16.5 9.5 5 5m0-5-5 5"/>'
const cloud =
  '<path d="M20.7 20.8H8a5.2 5.2 0 0 1-.5-10.38A7.23 7.23 0 0 1 21 10a5.42 5.42 0 1 1-.3 10.8Z" fill="currentColor"/>'
const sun =
  '<circle cx="14" cy="12" r="5.4" fill="currentColor"/><path d="M14 1v2.5m0 17V23M3 12h2.5m17 0H25M6 4l2 2m12 12 2 2M6 20l2-2M20 6l2-2"/>'
const moon =
  '<path d="M20.6 17.4A10.8 10.8 0 0 1 10.8 2 10.4 10.4 0 1 0 23 17a9 9 0 0 1-2.4.4Z" fill="currentColor"/>'
export function weatherIcon(w: Weather) {
  const body = phase(w).day > 0.45 ? sun : moon
  if (w.snow > 0.02)
    return '<path d="m14 1 0 22M4.5 6.5l19 11m-19 0 19-11M10.5 2.5 14 6l3.5-3.5m-7 19L14 18l3.5 3.5M5 10h4V6M5 14h4v4m14-4h-4v4m4-8h-4V6"/>'
  if (w.rain > 0.025) {
    const top = '<g transform="translate(2,-3) scale(.85)">' + cloud + '</g>'
    if (w.rain > 0.78)
      return top + '<path d="m14 11-3.5 7H14L12.5 24l6-8.8H15l2-4.2Z" stroke="none" fill="currentColor"/>'
    return top + '<path d="M9 18 7 22m7-4-2 4m7-4-2 4"/>'
  }
  if (w.mist > 0.1) return '<path d="M4 8h19M1 12h21M7 16h18M3 20h19"/>'
  if (w.observation ? w.observation.code === 3 : w.cloud >= 0.5) return cloud
  if (w.observation ? w.observation.code === 2 : w.cloud >= 0.25)
    return (
      '<g transform="translate(-.5,.3) scale(.68)">' +
      body +
      '</g><g transform="translate(5,5) scale(.83)">' +
      cloud +
      '</g>'
    )
  return body
}
export type Scrub = 'time' | 'rain' | 'draw'
export class Ruler {
  private ctx: CanvasRenderingContext2D
  mode: Scrub = 'time'
  until = -5
  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
  }
  show(mode: Scrub, t: number, delay = 0.41) {
    this.canvas.toggleAttribute('data-time', mode === 'time')
    this.mode = mode
    this.until = t + delay
  }
  hide() {
    this.until = -1
    this.canvas.removeAttribute('data-time')
    this.canvas.style.opacity = '0'
  }
  draw(w: Weather, t: number, h24: boolean) {
    if (this.until < 0) return
    if (t >= this.until) {
      this.hide()
      return
    }
    fitCanvas(this.canvas, 1)
    const c = this.ctx
    const s = this.canvas.width / 720,
      height = this.canvas.height / s
    this.canvas.style.opacity = String(clamp((this.until - t) * 5))
    c.save()
    c.scale(s, s)
    c.clearRect(0, 0, 720, height)
    c.shadowColor = '#14283a'
    c.shadowBlur = s * 3
    c.shadowOffsetY = s
    c.strokeStyle = 'white'
    c.fillStyle = 'white'
    if (this.mode === 'time') {
      const y = height - 61
      const spread = 115
      c.textAlign = 'center'
      c.font = '560 16px Inter, sans-serif'
      for (let tick = Math.floor(w.hour * 4) - 10; tick <= Math.floor(w.hour * 4) + 10; tick++) {
        const x = 360 + (tick * 0.25 - w.hour) * spread
        const major = tick % 4 === 0
        c.globalAlpha = clamp(1 - (Math.abs(x - 360) / 234) ** 2) * 0.98
        c.fillRect(x - 0.8, y, major ? 2.3 : 1.62, major ? 15 : 7.4)
        if (major) c.fillText(displayClock(tick / 4, h24).replace(':00', h24 ? ':00' : ''), x, y + 38)
      }
      c.globalAlpha = 1
      c.beginPath()
      c.moveTo(355, y - 12)
      c.lineTo(365, y - 12)
      c.lineTo(360, y - 4)
      c.fill()
    } else if (this.mode === 'rain') {
      const track = Math.min(height * 0.395, 225),
        x = 683,
        y = height * 0.53 - track / 2
      c.lineCap = 'round'
      for (let i = 0; i < 17; i++) {
        c.lineWidth = 2.2
        c.globalAlpha = i / 16 > w.rain ? 0.4 : 1
        c.beginPath()
        c.moveTo(x, y + (i * track) / 16)
        c.lineTo(x - (i % 4 ? 6 : 13), y + (i * track) / 16)
        c.stroke()
      }
      c.globalAlpha = 1
      c.beginPath()
      c.arc(x - 6, y + w.rain * track, 6, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
}
