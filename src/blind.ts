import { fitCanvas } from './renderer'
import { clamp, lerp, random, smooth } from './weather'

// The lift rail leads. Each pitched slat stops at its own rung on the ladder
// cord. A short overlap keeps the change of scenery hidden behind closed wood.
export class Blind {
  private ctx: CanvasRenderingContext2D
  private raisedAt = -100
  private afterClose: (() => void) | undefined
  private home = true
  private pattern: CanvasPattern
  private duration = 0.91
  private lower = 0.38
  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    const grain = document.createElement('canvas')
    grain.width = 256
    grain.height = 128
    const ctx = grain.getContext('2d')!,
      n = random(24345)
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 256; ) {
        const width = 2 + n() * 36
        ctx.fillStyle = n() > 0.52 ? '#73391b' : '#fff'
        ctx.globalAlpha = n() * 0.078
        ctx.fillRect(x, y, width, 1)
        x += width
      }
    }
    this.pattern = this.ctx.createPattern(grain, 'repeat')!
  }
  get active() {
    return !this.home
  }
  get elapsed() {
    return this.raisedAt
  }
  close(t: number, callback: () => void) {
    if (!this.afterClose) this.raisedAt = t
    this.afterClose = callback
    this.canvas.style.display = 'block'
    this.home = false
  }
  update(t: number, day: number, reduce: boolean) {
    if (this.home) return
    const elapsed = reduce ? this.duration : t - this.raisedAt
    if (elapsed >= this.lower && this.afterClose) {
      this.afterClose()
      this.afterClose = undefined
    }
    if (elapsed >= this.duration) {
      this.canvas.style.display = 'none'
      this.home = true
      return
    }
    fitCanvas(this.canvas)
    const w = this.canvas.width,
      h = this.canvas.height,
      c = this.ctx
    const opening = elapsed > this.lower + 0.078
    const u = opening
      ? 1 - clamp((elapsed - this.lower - 0.078) / (this.duration - this.lower - 0.078))
      : clamp(elapsed / this.lower)
    const progress = smooth(0, 1, u)
    const n = Math.max(9, Math.round((h / w) * 16.4)),
      row = h / n
    const cover = (h + 1.16 * row) * progress - 0.78 * row
    const angle = smooth(0.42, 0.976, u)
    const depth = lerp(0.81, 1.087, angle) * row
    const railY = cover - row * 0.39
    const brightness = 0.72 + 0.28 * day
    c.clearRect(0, 0, w, h)
    c.save()
    c.filter = 'brightness(' + brightness + ')'
    // Draw up to and beyond the top of the window so each slat lands
    // against the one before it. The last slat is a slightly thicker rail.
    for (let i = 0; i <= n + 1; i++) {
      const y = railY - row * (i + 0.93)
      if (y + depth < 0) break
      const slat = c.createLinearGradient(0, y, 0, y + depth)
      slat.addColorStop(0, '#826b51')
      slat.addColorStop(0.1, '#c6b290')
      slat.addColorStop(0.42, '#e9d9b9')
      slat.addColorStop(0.89, '#fbefd4')
      slat.addColorStop(0.947, '#fff7df')
      slat.addColorStop(1, '#b89b77')
      c.fillStyle = slat
      c.fillRect(0, y, w, depth + 1)
      c.fillStyle = this.pattern
      c.fillRect(0, y, w, depth)
    }
    const falloff = c.createLinearGradient(0, 0, w, 0)
    falloff.addColorStop(0, '#301b134f')
    falloff.addColorStop(0.11, '#66341010')
    falloff.addColorStop(0.56, '#fffdf610')
    falloff.addColorStop(0.93, '#fff1c21a')
    falloff.addColorStop(1, '#35150069')
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = falloff
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'source-over'
    for (const x of [w * 0.109, w * 0.891]) {
      const cord = c.createLinearGradient(x - row * 0.05, 0, x + row * 0.073, 0)
      cord.addColorStop(0, '#46271528')
      cord.addColorStop(0.18, '#7e6237a0')
      cord.addColorStop(0.36, '#fff7da')
      cord.addColorStop(0.55, '#e6d5b6')
      cord.addColorStop(0.72, '#b49267')
      cord.addColorStop(1, '#4f2a1811')
      c.fillStyle = cord
      c.fillRect(x - row * 0.05, 0, row * 0.123, Math.max(0, railY + 2))
    }
    const rail = c.createLinearGradient(0, railY, 0, cover)
    rail.addColorStop(0, '#91714a')
    rail.addColorStop(0.09, '#fcf1da')
    rail.addColorStop(0.72, '#e5d4b9')
    rail.addColorStop(0.93, '#b6946f')
    rail.addColorStop(1, '#775034')
    c.fillStyle = rail
    c.fillRect(0, railY, w, row * 0.39 + 1)
    c.restore()
  }
}
