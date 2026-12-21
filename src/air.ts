import { clamp, lerp, random, smooth } from './weather'
import { fly } from './motion/flight'
import { newCanvas } from './renderer'

type Point = [number, number]
type Bolt = { path: Path2D; thickness: number; length: number }

// A discharge follows a jagged leader with progressively thinner forks.
// Every branch is constructed once and illuminated by one return stroke.
function fracture(start: Point, end: Point, n: number, rng: () => number): Point[] {
  const [x, y] = start,
    [u, v] = end
  if (n <= 0) return [start, end]
  const s = 0.35 + rng() * 0.3,
    side = (rng() - 0.5) * 0.575
  const mid: Point = [lerp(x, u, s) - (v - y) * side, lerp(y, v, s) + (u - x) * side]
  return [...fracture(start, mid, n - 1, rng).slice(0, -1), ...fracture(mid, end, n - 1, rng)]
}

export class Air {
  canvas = newCanvas()
  private ctx = this.canvas.getContext('2d')!
  private strikeAt = -100
  private due = Infinity
  private bolts: Bolt[] = []
  private rng = random(64179)
  private lastX = 0.36
  private hadStorm = false
  private entered = 0
  private city = -1
  flash = 0
  bolt = 0
  onThunder = () => {}
  reset() {
    this.strikeAt = -100
    this.due = Infinity
    this.hadStorm = false
    this.flash = 0
    this.bolt = 0
  }
  track(x: number) {
    this.lastX = clamp(x, 0.26, 0.79)
  }
  private discharge(t: number) {
    const rng = this.rng,
      x = this.lastX
    this.strikeAt = t
    this.due = t + 6.4 + rng() * 10.5
    this.lastX = 0.26 + rng() * 0.52
    this.bolts = []
    const add = (a: Point, b: Point, thickness: number, n: number) => {
      const points = fracture(a, b, n, rng)
      const path = new Path2D()
      path.moveTo(...points[0])
      for (const p of points.slice(1)) path.lineTo(...p)
      this.bolts.push({ path, thickness, length: rng() })
      if (n > 4)
        for (let i = 0; i < (n === 8 ? 11 : 3); i++) {
          const from = points[Math.floor((0.055 + rng() * 0.73) * points.length)]
          const size = (0.1 + rng() * 0.28) * (n === 8 ? 1 : 0.43)
          const reach: Point = [
            from[0] + size * (rng() < 0.5 ? -1 : 1) * (0.37 + rng() * 0.51),
            from[1] + size * (0.38 + rng() * 0.67),
          ]
          add(from, reach, thickness * (0.28 + rng() * 0.23), n - 2)
        }
    }
    const sign = x > 0.5 ? -1 : 1
    add([x - sign * 0.193, -0.074], [x + sign * 0.029, 0.746], 0.003, 8)
    this.onThunder()
  }
  update(t: number, storm: boolean, reduce: boolean) {
    if (storm && !this.hadStorm) this.due = Math.max(this.strikeAt + 4.5, t + 0.265)
    if (!storm) this.due = Infinity
    this.hadStorm = storm
    if (storm && t >= this.due) this.discharge(t)
    const elapsed = t - this.strikeAt
    this.bolt = reduce ? 0 : 1 - smooth(0.104, 0.506, elapsed)
    this.flash = reduce ? 0 : smooth(0, 0.049, elapsed) * Math.exp(-Math.max(0, elapsed - 0.053) * 5.9)
    if (elapsed > 0.82) this.flash = 0
  }
  private lightning(w: number, h: number, elapsed: number) {
    const c = this.ctx
    c.save()
    c.scale(w, h)
    c.globalCompositeOperation = 'lighter'
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (const { path, thickness, length } of this.bolts) {
      const main = thickness > 0.002
      c.globalAlpha = this.bolt * (main ? 1 : 0.38 + length * 0.6) * clamp(1 - (main ? 0 : elapsed * 2.7))
      for (const [width, color] of [
        [22, '#7e80ff24'],
        [8, '#a8c7ff44'],
        [3, '#d7e6ff9e'],
        [1, '#ffffff'],
      ] as const) {
        if (!main && width > 10) continue
        c.lineWidth = thickness * width
        c.strokeStyle = color
        c.stroke(path)
      }
    }
    c.restore()
  }
  draw(
    t: number,
    aspect: number,
    horizon: number,
    visibility: number,
    reduce: boolean,
    city: number,
    day: number,
    storm: number,
  ) {
    const w = 1190,
      h = Math.round(w / aspect)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    const c = this.ctx
    c.clearRect(0, 0, w, h)
    if (this.city !== city) {
      this.city = city
      this.entered = t
    }
    if (!reduce) fly(c, t, city, day, storm, t - this.entered)
    if (visibility > 0.01 && !reduce) {
      c.fillStyle = '#141b21'
      for (let i = 0; i < 6; i++) {
        const phase = i * 2.342
        const depth = 1 - 0.077 * i
        const time = ((t * 0.047 + 1.534) % 1.92) - 0.96
        const x = (time + 0.098) * w - i * 0.045 * w
        const y =
          (horizon - 0.267 - 0.024 * i + 0.009 * Math.sin(phase) + 0.042 * Math.sin(time * 6 + i * 0.63)) * h
        const scale = w * (0.0068 + Math.sin(phase) * 0.00125) * depth
        if (x < -2 * scale || x > w + 2 * scale) continue
        const lift =
          Math.sin(phase + t * 12) * smooth(0, 0.47, Math.sin(0.79 * t + phase * 0.12)) * 0.39 - 0.16
        c.save()
        c.translate(x, y)
        c.scale(scale, scale)
        c.rotate(Math.sin(t * 1.1 + phase) * 0.27)
        c.globalAlpha = visibility * 0.74 * depth
        c.beginPath()
        c.moveTo(-1, lift * 0.99)
        c.quadraticCurveTo(-0.59, lift - 0.22, 0, -0.094)
        c.quadraticCurveTo(0.39, lift - 0.26, 0.84, lift + 0.05)
        c.quadraticCurveTo(0.4, lift - 0.062, 0.12, 0.059)
        c.lineTo(0, 0.165)
        c.quadraticCurveTo(-0.456, lift - 0.07, -1, lift * 0.99)
        c.fill()
        c.restore()
      }
    }
    if (this.bolt > 0.001) this.lightning(w, h, t - this.strikeAt)
  }
}
