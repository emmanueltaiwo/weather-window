import { clamp, lerp, random } from './weather'
import { newCanvas } from './renderer'

type Bead = {
  x: number
  y: number
  r: number
  vy: number
  vx: number
  life: number
  phase: number
  run: number
}
type Speck = { x: number; y: number; r: number; age: number }
const sheet = () => newCanvas().getContext('2d')!

// Heights of two spherical caps add where water drops touch. The glass shader
// uses the gradient to find the surface normal and trace a refracted ray.
function brush(lens: boolean) {
  const n = lens ? 80 : 128
  const c = newCanvas(n, n),
    ctx = c.getContext('2d')!,
    map = ctx.createImageData(n, n),
    r = random(99)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dist = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2 - 1)
      const cos = 1 - dist * dist
      if (cos <= 0) continue
      const i = 4 * (x + y * n)
      map.data[i] = lens ? Math.pow(cos, 0.74) * 255 : 255
      map.data[i + 1] = lens ? Math.min(1, cos * 12) * 255 : 0
      map.data[i + 3] = lens ? 255 : clamp((0.98 - dist) * 5 + r() * 0.25) * 255
    }
  ctx.putImageData(map, 0, 0)
  return c
}
export class Water {
  drops = sheet()
  paths = sheet()
  private cap = brush(true)
  private stroke = brush(false)
  private rng = random(583)
  private beads: Bead[] = []
  private specs: Speck[] = []
  private width = 1050
  private height = 720
  private last?: { x: number; y: number }
  private debt = 0
  private cleared = 0
  private previousRain = 0
  private buckets = new Map<number, Bead>()
  private held = 0
  resize(aspect: number) {
    const w = Math.round(1110 * Math.min(1, Math.sqrt(aspect))),
      h = Math.round(w / aspect)
    if (w === this.width && h === this.height && this.drops.canvas.width > 1) return
    for (const b of [...this.beads, ...this.specs]) {
      b.x *= w / this.width
      b.y *= h / this.height
    }
    this.width = w
    this.height = h
    const saved = newCanvas(this.paths.canvas.width, this.paths.canvas.height)
    saved.getContext('2d')!.drawImage(this.paths.canvas, 0, 0)
    for (const c of [this.drops, this.paths]) {
      c.canvas.width = w
      c.canvas.height = h
    }
    this.paths.drawImage(saved, 0, 0, w, h)
    this.last = undefined
  }
  reset() {
    this.debt = 0
    this.beads.length = 0
    this.specs.length = 0
    this.held = 0
    this.previousRain = 0
    this.drops.clearRect(0, 0, this.width, this.height)
    this.clearWriting()
  }
  clearWriting() {
    this.paths.clearRect(0, 0, this.width, this.height)
    this.cleared = 0
    this.last = undefined
  }
  lift() {
    this.last = undefined
  }
  get active() {
    return !!(this.beads.length || this.specs.length || this.cleared > 0)
  }
  wipe(u: number, v: number, strong: boolean) {
    const x = u * this.width,
      y = v * this.height,
      r = Math.min(this.width, this.height) * (strong ? 0.049 : 0.065)
    const prev = this.last ?? { x, y },
      dx = x - prev.x,
      dy = y - prev.y
    const length = Math.hypot(dx, dy),
      count = Math.max(1, Math.ceil(length / (r * 0.18)))
    const ctx = this.paths
    ctx.globalCompositeOperation = 'source-over'
    for (let i = 1; i <= count; i++) {
      const px = lerp(prev.x, x, i / count),
        py = lerp(prev.y, y, i / count)
      const rad = r * (0.96 + this.rng() * 0.09)
      ctx.drawImage(this.stroke, px - rad, py - rad, rad * 2, rad * 2)
      if (i % 2 === 0)
        for (const s of [-1, 1]) {
          const k = (s * (1.03 + this.rng() * 0.13) * rad) / Math.max(length, 0.01)
          this.specs.push({
            x: px + dy * k,
            y: py - dx * k,
            r: 0.7 + this.rng() * 1.6,
            age: 1.5 + this.rng() * 2.5,
          })
        }
    }
    const hit = (b: Speck | Bead) => {
      const t = clamp(((b.x - prev.x) * dx + (b.y - prev.y) * dy) / Math.max(length * length, 1e-6))
      return (b.x - prev.x - dx * t) ** 2 + (b.y - prev.y - dy * t) ** 2 < r * r
    }
    for (const b of this.beads) if (hit(b)) b.life = 0
    for (const b of this.specs) if (hit(b)) b.age = 0
    this.last = { x, y }
    this.cleared = 1
    this.held = strong ? 13 : 0.8
  }
  private spawn() {
    const n = this.rng,
      r = 1.25 + Math.pow(n(), 3.94) * 8.96,
      moving = r > 5.6 && n() > 0.36
    this.beads.push({
      x: n() * this.width,
      y: n() * (this.height + 18) - 18,
      r,
      vy: moving ? 18 + n() * 70 : 0,
      vx: 0,
      life: 1.2 + n() * 5.5,
      phase: n() * 6.28,
      run: moving ? 80 + n() * this.height : 0,
    })
  }

  advance(dt: number, t: number, rain: number, fog: number, reduce: boolean) {
    const n = this.rng,
      wet = rain > 0.025
    if (this.cleared) {
      this.held -= dt
      if (this.held <= 0) {
        const c = this.paths,
          strength = fog > 0.12 ? 0.49 : wet ? 1.5 : 3.1
        c.globalCompositeOperation = 'destination-out'
        c.fillStyle = 'rgba(0,0,0,' + clamp(dt * strength) + ')'
        c.fillRect(0, 0, this.width, this.height)
        this.cleared *= Math.exp(-dt * strength)
        if (this.cleared < 0.016) this.clearWriting()
      }
    }
    if (wet) {
      this.debt += (reduce ? 0 : dt) * rain * 242 + Math.max(0, rain - this.previousRain) * 406
      for (; this.debt >= 1; this.debt--) if (this.beads.length < 1150) this.spawn()
    }
    this.previousRain = wet ? rain : 0
    const c = this.drops
    c.globalCompositeOperation = 'source-over'
    c.clearRect(0, 0, this.width, this.height)
    c.globalCompositeOperation = 'lighter'
    this.buckets.clear()
    const draw = (b: { x: number; y: number }, r: number, h: number) => {
      if (r < 0.28) return
      c.globalAlpha = Math.min(1, (r + 1.4) / 11)
      c.drawImage(this.cap, b.x - r, b.y - h, r * 2, h * 2)
    }
    let end = 0
    for (const b of this.specs) {
      b.age -= dt * (wet || fog > 0.25 ? 1 : 6)
      if (b.age <= 0) continue
      draw(b, b.r * Math.min(b.age * 2, 1), b.r * 1.15)
      this.specs[end++] = b
    }
    this.specs.length = end
    end = 0
    for (const b of this.beads) {
      b.life -= reduce && wet ? 0 : dt * (wet ? 1 : 5)
      if (b.life <= 0 || b.y > this.height + 32 || b.r < 0.65) continue
      // Coalescence conserves volume. Once pinning breaks, gravity accelerates
      // the heavier bead, shedding a string of tiny droplets along the path.
      const ix = Math.floor(b.x / 18),
        iy = Math.floor(b.y / 18)
      if (b.r > 2.3 && !reduce) {
        for (let k = -1; k <= 1; k++)
          for (let j = -1; j <= 1; j++) {
            const a = this.buckets.get(ix + k + (iy + j) * 128)
            if (!a || !a.life) continue
            if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 < (b.r + a.r) ** 2 * 0.74) {
              const sum = b.r ** 3 + a.r ** 3,
                m = a.r ** 3 / sum
              b.x = lerp(b.x, a.x, m)
              b.y = lerp(b.y, a.y, m)
              b.r = Math.min(15, Math.cbrt(sum))
              b.vy = Math.max(a.vy, b.vy)
              if (b.r > 5.7) b.run = 50 + n() * 480
              a.life = 0
            }
          }
        this.buckets.set(ix + iy * 128, b)
      }
      if (b.run > 0 && !reduce) {
        const v = Math.min(b.r * b.r * 4.7, 675) * (0.84 + Math.sin(b.phase + t * 8) * 0.21)
        b.vy += (v - b.vy) * Math.min(1, dt * 8)
        b.vx += (Math.sin(b.y * 0.044 + b.phase) * b.vy * 0.102 - b.vx) * Math.min(1, dt * 13)
        const distance = b.vy * dt
        if (n() < distance * 0.23 && this.specs.length < 1800) {
          this.specs.push({
            x: b.x,
            y: b.y,
            r: Math.min(3.9, b.r * (0.07 + n() * 0.27)),
            age: 0.53 + n() * 2.6,
          })
        }
        b.x += b.vx * dt
        b.y += distance
        b.run -= distance
        b.r *= 1 - dt * 0.083
      } else b.vy *= Math.exp(-dt * 17)
      const r = b.r * Math.min(1, Math.sqrt(b.life * 2.2))
      draw(b, r, r * (1 + 0.075 * Math.cos(b.phase) + Math.min(0.88, b.vy * 0.00152)))
      this.beads[end++] = b
    }
    this.beads.length = end
    c.globalAlpha = 1
  }
}
