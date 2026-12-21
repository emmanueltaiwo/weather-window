import { clamp, lerp, phase, type Weather } from '../weather'

export type Point = [number, number]
export type Vec = [number, number, number]
export type Paint = string | CanvasGradient
export const tau = Math.PI * 2
export const fract = (n: number) => n - Math.floor(n)
export const cycle = (n: number, duration: number) => fract(n / duration) * duration
export const mix2 = (a: Point, b: Point, t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
export const mix3 = (a: Vec, b: Vec, t: number): Vec => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
]
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const distance = (a: Vec, b: Vec) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])

/** Pinhole projection. Positive Y points up, positive Z goes into the scene.
 * A photo's horizon fixes all sizes and speeds on its ground plane. */
export class Camera {
  constructor(
    readonly cx: number,
    readonly horizon: number,
    readonly focal: number,
    readonly height: number,
  ) {}
  point = (x: number, y: number, z: number): Point => {
    const s = this.focal / Math.max(0.2, z)
    return [this.cx + x * s, this.horizon + (this.height - y) * s]
  }
  project = (p: Vec) => this.point(...p)
  scale(z: number) {
    return this.focal / z
  }
  ground(x: number, y: number): Vec {
    const inv = this.height / (y - this.horizon)
    return [(x - this.cx) * inv, 0, this.focal * inv]
  }
  body(origin: Vec, yaw: number, scale = 1, pitch = 0, roll = 0) {
    const si = Math.sin(yaw),
      co = Math.cos(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      cr = Math.cos(roll),
      sr = Math.sin(roll)
    return (x: number, y: number, z: number): Vec => {
      const side = (x * cr - y * sr) * scale,
        up = (y * cr + x * sr) * scale,
        ahead = z * scale
      const lon = ahead * cp - up * sp
      return [
        origin[0] + co * side + si * lon,
        origin[1] + up * cp + ahead * sp,
        origin[2] + co * lon - si * side,
      ]
    }
  }
}

/** Vector rasterizer for independent 3D actors, in the coordinate system of
 * the 1536 × 1024 environment. Draw order is far to near on each road. */
export class Stage {
  day: number
  night: number
  sunset: number
  storm: number
  rain: number
  wind: number
  sun: number
  constructor(
    readonly c: CanvasRenderingContext2D,
    readonly time: number,
    w: Weather,
  ) {
    const state = phase(w)
    this.day = state.day
    this.night = state.night
    this.sunset = state.sunset
    this.storm = state.storm
    this.rain = w.rain
    this.wind = w.wind
    this.sun = Math.cos(state.angle * Math.PI)
    c.lineJoin = 'round'
    c.lineCap = 'round'
  }
  poly(points: Point[], fill: Paint, stroke?: Paint, width = 1) {
    const c = this.c
    c.beginPath()
    c.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i])
    c.closePath()
    c.fillStyle = fill
    c.fill()
    if (stroke) {
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke()
    }
  }
  path(points: Point[], stroke: Paint, width: number) {
    const c = this.c
    c.beginPath()
    c.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i])
    c.lineWidth = Math.max(0.0001, width)
    c.strokeStyle = stroke
    c.stroke()
  }
  disk(center: Point, rx: number, ry: number, fill: Paint, angle = 0) {
    if (rx <= 0 || ry <= 0) return
    const c = this.c
    c.beginPath()
    c.ellipse(center[0], center[1], rx, ry, angle, 0, tau)
    c.fillStyle = fill
    c.fill()
  }
  gradient(a: Point, b: Point, ...colors: string[]) {
    const g = this.c.createLinearGradient(a[0], a[1], b[0], b[1])
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  glow(p: Point, r: number, color: string, alpha: number, ratio = 1) {
    if (alpha < 0.008 || r < 0.1) return
    const c = this.c
    c.save()
    c.translate(...p)
    c.scale(1, ratio)
    c.globalAlpha *= clamp(alpha)
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, r)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color.slice(0, 7) + '00')
    c.fillStyle = gradient
    c.fillRect(-r, -r, 2 * r, 2 * r)
    c.restore()
  }
  lamp(p: Point, r: number, rear = false, level = 1) {
    const amount = clamp(level) * (0.27 + 0.73 * Math.max(this.storm, this.night, this.sunset * 0.57))
    this.glow(p, 6 * r, rear ? '#ff3f0d' : '#ffbe54', amount * 0.63)
    this.glow(p, 2.7 * r, rear ? '#ff1500' : '#ffd686', amount * 0.77)
    this.disk(p, r, r * 0.82, rear ? '#ff390d' : '#fff6c7')
    this.disk(p, r * 0.56, r * 0.48, rear ? '#ffb285' : '#ffffff')
  }
  // The cast shadow follows the direction of the light and narrows when
  // cloud cover reduces the ratio of direct to diffuse light.
  shadow(cam: Camera, world: Vec, ground = 0): Point {
    const height = world[1] - ground
    return cam.point(
      world[0] + height * lerp(this.sun * 1.19, -0.93, this.night),
      ground,
      world[2] - height * (0.69 + Math.abs(this.sun) * 0.41),
    )
  }
  get opacity() {
    return (0.32 + 0.26 * this.night) * (1 - 0.68 * this.storm)
  }
}
