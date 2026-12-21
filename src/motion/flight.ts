import { clamp, smooth } from '../weather'
import { cycle, tau } from './stage'

// The air layer is behind every crane, roof and tower. Both aircraft have
// independent ground tracks, airframe lights and an anti-collision strobe.
export function fly(
  c: CanvasRenderingContext2D,
  t: number,
  city: number,
  day: number,
  storm: number,
  age: number,
) {
  const w = c.canvas.width,
    h = c.canvas.height
  const helo = city === 3
  if (!helo && city !== 1) return
  const seconds = cycle(age + (helo ? 3.9 : 5.25), helo ? 24.8 : 31.4)
  const across = seconds / (helo ? 14.83 : 16.91)
  if (across > 1) return
  const x = w * (helo ? 1.063 - across * 1.13 : across * 1.17 - 0.08)
  const y = helo
    ? h * (0.341 - 0.077 * across + 0.018 * Math.sin(4.23 * across)) + Math.sin(t * 1.71) * 0.95
    : h * (0.433 - 0.273 * across)
  const size = w * (helo ? 0.0175 : 0.0231) * (1.06 - 0.25 * across)
  const flash = Math.pow(Math.max(0, Math.cos(t * 5.27)), 20)
  c.save()
  c.translate(x, y)
  c.scale(size * (helo ? -1 : 1), size)
  c.rotate(helo ? -0.048 + 0.018 * Math.sin(2.57 * t) : -0.134)
  c.globalAlpha = (0.79 + 0.1 * day) * (1 - smooth(0.32, 1, storm) * 0.82)
  const hull = c.createLinearGradient(0, -0.23, 0, 0.27)
  hull.addColorStop(0, helo ? '#86949f' : day > 0.33 ? '#d7d1bf' : '#5c6471')
  hull.addColorStop(0.49, helo ? '#243042' : '#414761')
  hull.addColorStop(1, '#101626')
  function path(coords: number[], color: string | CanvasGradient, width = 0) {
    c.beginPath()
    c.moveTo(coords[0], coords[1])
    for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
    if (width) {
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    } else {
      c.closePath()
      c.fillStyle = color
      c.fill()
    }
  }
  function lamp(x: number, y: number, red: boolean, level: number) {
    if (level < 0.04) return
    c.save()
    c.globalAlpha *= clamp(level)
    const r = 0.258 + 0.096 * (1 - day)
    const grad = c.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, red ? '#ff3205' : '#fff9cb')
    grad.addColorStop(1, red ? '#ff281000' : '#ffeaaa00')
    c.fillStyle = grad
    c.fillRect(x - r, y - r, r * 2, r * 2)
    c.fillStyle = red ? '#ffc391' : '#ffffff'
    c.beginPath()
    c.arc(x, y, 0.047, 0, tau)
    c.fill()
    c.restore()
  }
  if (helo) {
    path(
      [
        -0.04, -0.25, 0.417, -0.266, 0.69, -0.191, 0.866, -0.016, 0.88, 0.117, 0.661, 0.215, 0.067, 0.21,
        -0.27, 0.075, -0.995, -0.026, -1.08, -0.32, -0.971, -0.287, -0.85, -0.099, -0.276, -0.103,
      ],
      hull,
    )
    path([0.476, -0.21, 0.662, -0.147, 0.812, 0.021, 0.57, 0.006], '#98a3aa')
    path([0.104, -0.198, 0.408, -0.207, 0.462, 0.013, 0.108, 0.008], '#151d29')
    path([-0.178, -0.114, 0.029, -0.188, 0.039, -0.001, -0.167, 0.003], '#192333')
    path([0.073, 0.174, -0.013, 0.309, 0.662, 0.309, 0.768, 0.22], '#20202c', 0.036)
    path([0.452, 0.176, 0.515, 0.303], '#151625', 0.036)
    path([-0.152, 0.311, 0.83, 0.311, 0.911, 0.282], '#101b28', 0.036)
    path([0.167, -0.257, 0.169, -0.405], '#172031', 0.06)
    // Short exposure swept arcs plus a softer rotor disc prevent aliasing
    // at common refresh rates. The tail rotor spins in a different plane.
    c.fillStyle = '#141a2e37'
    c.beginPath()
    c.ellipse(0.166, -0.396, 1.196, 0.065, 0, 0, tau)
    c.fill()
    for (let i = 0; i < 3; i++) {
      const a = t * 36 + (i * tau) / 3
      path([0.17, -0.405, 0.17 + 1.2 * Math.cos(a), -0.406 + Math.sin(a) * 0.053], '#1c2739b0', 0.029)
    }
    for (let j = 0; j < 2; j++) {
      const a = t * 51 + j * Math.PI
      path([-0.99, -0.09, -0.99 + 0.177 * Math.cos(a), -0.09 + 0.177 * Math.sin(a)], '#1c27398f', 0.032)
    }
    lamp(-1.05, -0.28, true, 0.16 + flash)
    lamp(0.82, 0.14, false, (1 - 0.78 * day) * 0.86)
  } else {
    path([-0.041, -0.005, -0.361, -0.34, -0.279, -0.348, 0.211, -0.018], '#454956')
    path(
      [
        -0.957, -0.068, -0.969, -0.401, -0.848, -0.394, -0.635, -0.104, 0.66, -0.094, 0.827, -0.064, 0.95,
        0.045, 0.86, 0.095, 0.295, 0.121, -0.418, 0.091, -0.883, 0.023,
      ],
      hull,
    )
    path([-0.936, -0.369, -0.861, -0.365, -0.696, -0.137, -0.892, -0.133], '#b74731')
    path([-0.13, 0.036, 0.257, 0.043, -0.352, 0.393, -0.516, 0.412], '#263142')
    path([-0.532, 0.025, -0.82, 0.169, -0.926, 0.167, -0.796, 0.02], '#1c2633')
    path([0.053, 0.105, 0.233, 0.084, 0.212, 0.189, 0.056, 0.194], '#1a2032')
    lamp(-0.475, 0.386, true, 0.42 + 0.56 * flash)
    lamp(0.899, 0.055, false, 0.43 + 0.34 * (1 - day))
    lamp(-0.962, -0.353, false, flash)
  }
  c.restore()
}
